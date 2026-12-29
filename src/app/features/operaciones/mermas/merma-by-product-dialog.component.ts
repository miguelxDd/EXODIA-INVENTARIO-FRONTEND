import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TextareaModule } from 'primeng/textarea';
import { catchError, map, of, switchMap, tap } from 'rxjs';
import { MERMA_UI } from '@core/constants';
import { LoteResponse, MermaPorProducto, MermaPorProductoRequest, MotivoMerma, UnidadResponse } from '@core/models';
import { LoteService, MermaService, ProductoService, UnidadService, WarehouseCacheService } from '@core/services';
import { CommandKey } from '@core/utils/command-key';
import { formatQuantity } from '@core/utils/format-quantity';
import { codedErrorMessage } from '@core/utils/inventario-errors';
import { DestinationLocationComponent } from '../../inventario/movimientos/destination-location.component';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { CATALOGO_UI } from '@core/constants/catalogo.constants';
import { ProductStockService } from '@core/services/product-stock.service';
import { AvailableStockComponent } from '@shared/components/available-stock/available-stock.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { serverFieldErrors } from '@core/utils/server-field-errors';

const UI = MERMA_UI.PRODUCT_DIALOG;

/** Create it when needed and destroy it on `closed`. */
@Component({
  selector: 'app-merma-by-product-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, ButtonModule, DialogModule, InputNumberModule, MessageModule, SelectModule, TableModule, TextareaModule,
    DestinationLocationComponent, FormFieldComponent, ProductoPickerComponent, AvailableStockComponent,
  ],
  template: `
    <p-dialog [header]="ui.TITLE" [visible]="true" (visibleChange)="closed.emit()" [modal]="true" [draggable]="false" styleClass="dialog-lg">
      <form class="form" [formGroup]="form" (ngSubmit)="simulate()" novalidate>
        <p class="help">{{ ui.HELP }}</p>
        <div class="form-grid">
          <app-form-field class="span-full" [label]="ui.WAREHOUSE" for="mp-warehouse" [error]="errors.of('bodegaId')" [control]="form.controls.bodegaId">
            <p-select inputId="mp-warehouse" formControlName="bodegaId" [options]="warehouses.bodegaOptions()" optionLabel="label" optionValue="id"
              [filter]="true" filterBy="label" appendTo="body" />
          </app-form-field>
          <app-form-field class="span-full" [label]="ui.PRODUCT" for="mp-product" [error]="errors.of('productoId')" [control]="form.controls.productoId" [messages]="stockMessages()">
            <app-producto-picker inputId="mp-product" formControlName="productoId" [stock]="stockSource()"
              [removeLabel]="stockUi.REMOVE_PRODUCT" (remove)="form.controls.productoId.reset(null)"
              (availabilityChange)="missingStock.set($event)" />
            @if (!missingStock()) {
            <app-available-stock [productId]="productId()" [warehouseId]="bodegaId()" [unitId]="unitId()" [unitLabel]="unitLabel()"
              [requested]="quantity()" />
            }
          </app-form-field>
          <app-form-field [label]="ui.LOCATION" for="mp-location" [error]="errors.of('ubicacionId')">
            <app-destination-location inputId="mp-location" [control]="form.controls.ubicacionId" [bodegaId]="bodegaId()"
              [label]="ui.LOCATION" [placeholder]="ui.LOCATION_ANY" [needsWarehouse]="ui.LOCATION_NEEDS_WAREHOUSE" [hint]="false" />
          </app-form-field>
          <app-form-field [label]="ui.QUANTITY" for="mp-quantity" [error]="errors.of('cantidad')" [control]="form.controls.cantidad">
            <p-inputNumber inputId="mp-quantity" formControlName="cantidad" [min]="0" [maxFractionDigits]="6" />
          </app-form-field>
          <app-form-field [label]="ui.UNIT" for="mp-unit" [error]="errors.of('unidadId')" [control]="form.controls.unidadId">
            <p-select inputId="mp-unit" formControlName="unidadId" [options]="unitOptions()" optionLabel="label" optionValue="value"
              [filter]="true" filterBy="label" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.LOT" for="mp-lot" [error]="errors.of('loteId')">
            <p-select inputId="mp-lot" formControlName="loteId" [options]="lotOptions()" optionLabel="label" optionValue="value"
              [showClear]="true" [filter]="true" filterBy="label" [placeholder]="ui.LOT_ANY" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.REASON" for="mp-reason" [error]="errors.of('motivoCodigo')" [control]="form.controls.motivoCodigo">
            <p-select inputId="mp-reason" formControlName="motivoCodigo" [options]="reasons" optionLabel="label" optionValue="value" appendTo="body" />
          </app-form-field>
          <app-form-field class="span-full" [label]="ui.COMMENTS" for="mp-comments" [error]="errors.of('comentarios')">
            <textarea pTextarea id="mp-comments" rows="2" formControlName="comentarios"></textarea>
          </app-form-field>
        </div>
        <button type="submit" class="sr-only" tabindex="-1" aria-hidden="true">{{ ui.SIMULATE }}</button>
      </form>

      @if (loadError()) { <p-message severity="warn" [text]="loadError()!" /> }
      @if (error()) { <p-message severity="error" [text]="error()!" /> }
      @if (rows(); as plan) {
        <h3>{{ ui.PLAN }}</h3>
        <p-table [value]="plan" styleClass="p-datatable-sm" [tableStyle]="{ 'min-width': '22rem' }">
          <ng-template #header>
            <tr><th>{{ ui.CONTAINER }}</th><th class="num">{{ ui.AVAILABLE }}</th><th class="num">{{ ui.TAKES }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr><td><code>{{ row.code }}</code></td><td class="num">{{ row.available }}</td><td class="num">{{ row.takes }}</td></tr>
          </ng-template>
        </p-table>
      }

      <ng-template #footer>
        <p-button type="button" [label]="mermaUi.CANCEL" severity="secondary" [text]="true" (onClick)="closed.emit()" />
        <p-button type="button" [label]="ui.SIMULATE" severity="secondary" [outlined]="true" [loading]="simulating()" [disabled]="missingStock()" (onClick)="simulate()" />
        <p-button type="button" [label]="ui.CONFIRM" icon="pi pi-check" [loading]="saving()" [disabled]="!rows() || missingStock()" (onClick)="confirm()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .help { margin: 0; color: var(--p-text-muted-color); }
    h3 { margin: 1rem 0 0.5rem; font-size: 0.95rem; }
    .num { text-align: right; }
  `,
})
export class MermaByProductDialogComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly service = inject(MermaService);
  private readonly lots = inject(LoteService);
  private readonly products = inject(ProductoService);
  readonly warehouses = inject(WarehouseCacheService);
  private readonly key = new CommandKey();

  readonly done = output<string>();
  readonly closed = output<void>();

  readonly ui = UI;
  readonly mermaUi = MERMA_UI;
  readonly reasons = Object.entries(MERMA_UI.REASONS).map(([value, label]) => ({ value: value as MotivoMerma, label }));
  readonly form = new FormGroup({
    productoId: new FormControl<number | null>(null, [Validators.required]),
    bodegaId: new FormControl<number | null>(null, [Validators.required]),
    ubicacionId: new FormControl<number | null>(null),
    cantidad: new FormControl<number | null>(null, [Validators.required, Validators.min(0.000001)]),
    unidadId: new FormControl<number | null>(null, [Validators.required]),
    loteId: new FormControl<number | null>(null),
    motivoCodigo: new FormControl<MotivoMerma | null>(null, [Validators.required]),
    comentarios: new FormControl('', { nonNullable: true }),
  });

  readonly errors = serverFieldErrors([this.form]);
  private readonly units = signal<UnidadResponse[]>([]);
  private readonly lotList = signal<LoteResponse[]>([]);
  readonly loadError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly simulating = signal(false);
  readonly saving = signal(false);
  private readonly plan = signal<{ request: string; result: MermaPorProducto } | null>(null);

  private readonly value = toSignal(this.form.valueChanges);
  readonly bodegaId = computed(() => { this.value(); return this.form.controls.bodegaId.value; });
  readonly productId = computed(() => { this.value(); return this.form.controls.productoId.value; });
  readonly unitId = computed(() => { this.value(); return this.form.controls.unidadId.value; });
  readonly quantity = computed(() => { this.value(); return this.form.controls.cantidad.value; });
  readonly unitLabel = computed(() => this.units().find(u => u.id === this.unitId())?.nombre ?? '');
  private readonly productStock = inject(ProductStockService);
  readonly stockUi = CATALOGO_UI.PICKER.STOCK;
  readonly stockMessages = computed(() => ({ sinExistencias: this.stockUi.FIELD(this.stockSource().warehouseName) }));
  readonly missingStock = signal(false);
  readonly stockSource = computed(() => {
    const id = this.bodegaId();
    return this.productStock.forInventory(id, this.warehouses.bodegas().find(b => b.id === id)?.nombre ?? '');
  });
  readonly unitOptions = computed(() => this.units().map(u => ({ value: u.id, label: u.nombre })));
  readonly lotOptions = computed(() => this.lotList().map(l => ({ value: l.id, label: l.numeroLote })));
  // A plan only stands for the exact values it was simulated with.
  readonly rows = computed(() => {
    this.value();
    const plan = this.plan();
    if (!plan || plan.request !== JSON.stringify(this.request())) return null;
    return plan.result.asignaciones.map(a => ({
      code: a.codigoBarras, available: formatQuantity(a.disponible), takes: formatQuantity(a.cantidad),
    }));
  });

  constructor() {
    this.warehouses.loadBodegas();
    inject(UnidadService).listar().pipe(takeUntilDestroyed()).subscribe({
      next: units => this.units.set(units.filter(u => u.activo)),
      error: () => this.loadError.set(UI.UNITS_ERROR),
    });
    this.form.controls.productoId.valueChanges.pipe(
      tap(() => { this.lotList.set([]); this.form.patchValue({ loteId: null, unidadId: null }); }),
      switchMap(id => id == null ? of(null) : this.products.obtenerPorId(id).pipe(catchError(() => of(null)))),
      takeUntilDestroyed(),
    ).subscribe(product => {
      if (product && this.form.controls.unidadId.value == null) this.form.controls.unidadId.setValue(product.unidadBaseId);
    });
    this.form.controls.productoId.valueChanges.pipe(
      switchMap(id => id == null ? of([]) : this.lots.buscar({ productoId: id, tamanio: 100 }).pipe(map(page => page.contenido), catchError(() => {
        this.loadError.set(UI.LOTS_ERROR);
        return of([]);
      }))),
      takeUntilDestroyed(),
    ).subscribe(lots => this.lotList.set(lots));
    this.form.controls.bodegaId.valueChanges.pipe(takeUntilDestroyed())
      .subscribe(() => this.form.controls.ubicacionId.setValue(null));
  }

  simulate(): void {
    this.error.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const request = this.request();
    this.simulating.set(true);
    this.errors.clear();
    this.service.simulateByProduct(request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.simulating.set(false);
        this.plan.set({ request: JSON.stringify(request), result });
      },
      error: (err: unknown) => {
        this.simulating.set(false);
        this.plan.set(null);
        this.error.set(codedErrorMessage(err, UI.ERROR));
        if (this.errors.show(err)) focusFirstError(this.injector);
      },
    });
  }

  confirm(): void {
    if (this.saving() || !this.rows()) return;
    const request = this.request();
    this.saving.set(true);
    this.error.set(null);
    this.errors.clear();
    this.service.registerByProduct(request, this.key.for(request)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.done.emit(UI.DONE);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(codedErrorMessage(err, UI.ERROR));
        if (this.errors.show(err)) focusFirstError(this.injector);
      },
    });
  }

  private request(): MermaPorProductoRequest {
    const v = this.form.getRawValue();
    return {
      productoId: v.productoId!,
      bodegaId: v.bodegaId!,
      unidadId: v.unidadId!,
      cantidad: v.cantidad!,
      motivoCodigo: v.motivoCodigo!,
      ...(v.comentarios.trim() && { comentarios: v.comentarios.trim() }),
      ...(v.loteId != null && { loteId: v.loteId }),
      ...(v.ubicacionId != null && { ubicacionId: v.ubicacionId }),
    };
  }
}
