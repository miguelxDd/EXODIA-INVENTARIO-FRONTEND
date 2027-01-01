import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { VENTAS_UI } from '@core/constants';
import { ListaPrecios, OpcionUnidad, PrecioVenta, UnidadSeleccion } from '@core/models';
import { EquivalenciaCacheService, ListaPreciosService, ProductoCacheService, VentaService } from '@core/services';
import { optionBody } from '@core/utils/unidad-opcion';
import { UnidadPickerComponent } from '@shared/components/unidad-picker/unidad-picker.component';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { showFieldErrors } from '../field-errors';
import { PRICE_MESSAGES, UiError, fromIsoDate, serverDetail, toIsoDate } from '../ventas/venta-utils';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { businessNow } from '@core/utils/business-date';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-precios-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService, EquivalenciaCacheService],
  imports: [
    ReactiveFormsModule, ButtonModule, CheckboxModule, ConfirmDialogModule, DatePickerModule, FechaInicialDirective, DialogModule, SelectModule,
    InputNumberModule, MessageModule, TableModule, SkeletonModule, ToastModule, CurrencyPipe, IsoDatePipe,
    FormFieldComponent, ProductoLabelComponent, ProductoPickerComponent, UnidadPickerComponent, RequiereDeshabilitarDirective,
  ],
  template: `
    <p-toast />
    <p-confirmDialog />

    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <div class="header-actions">
        <p-button [label]="back" icon="pi pi-arrow-left" severity="secondary" [text]="true" (onClick)="goBack()" />
        <p-button [label]="ui.LISTS" icon="pi pi-list" severity="secondary" [outlined]="true" (onClick)="goLists()" />
        <p-button appRequiereDeshabilitar="ventas.precio.gestionar" [label]="ui.NEW" icon="pi pi-plus" (onClick)="open()" />
      </div>
    </div>

    @if (loadError()) {
      <div class="stack" role="alert">
        <p-message severity="error" [text]="loadError()!" />
        <div><p-button [label]="retry" icon="pi pi-refresh" severity="secondary" (onClick)="load()" /></div>
      </div>
    }

    <div class="surface-panel">
      <div class="filters">
        <p-select [formControl]="listFilter" [options]="listFilterOptions()" optionLabel="label" optionValue="id"
          [ariaLabel]="ui.LIST" />
      </div>

      <p-table [value]="rows()" [lazy]="true" (onLazyLoad)="onLazy($event)" [paginator]="true" [rows]="pageSize"
        [first]="first()" [totalRecords]="total()" [loading]="loading()" [scrollable]="true" styleClass="p-datatable-sm">
        <ng-template #header>
          <tr>
            <th>{{ ui.PRODUCT }}</th>
            <th>{{ ui.LIST }}</th>
            <th>{{ ui.UNIT }}</th>
            <th class="num">{{ ui.PRICE }}</th>
            <th>{{ ui.VAT_COLUMN }}</th>
            <th>{{ ui.FROM }}</th>
            <th>{{ ui.TO }}</th>
            <th><span class="sr-only">{{ ui.ACTIONS }}</span></th>
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td><app-producto-label [id]="row.productoId" /></td>
            <td>{{ listName(row.listaId) }}@if (row.desdeCantidad) { · {{ ui.FROM_QUANTITY }} {{ row.desdeCantidad }} }</td>
            <td>
              @switch (units.state(row.productoId).status) {
                @case ('loading') { <p-skeleton width="6rem" /> }
                @default { {{ unitName(row) ?? ui.UNIT_UNKNOWN }} }
              }
            </td>
            <td class="num">{{ row.precio | currency: 'USD' : 'symbol' : '1.2-6' }}</td>
            <td>{{ row.incluyeIva ? ui.WITH_VAT : ui.WITHOUT_VAT }}</td>
            <td>{{ row.vigenteDesde | isoDate }}</td>
            <td>{{ row.vigenteHasta ? (row.vigenteHasta | isoDate) : ui.OPEN_END }}</td>
            <td class="actions">
              <p-button appRequiereDeshabilitar="ventas.precio.gestionar" icon="pi pi-pencil" [text]="true" [rounded]="true" [requiereAyuda]="ui.EDIT" [ariaLabel]="ui.EDIT" (onClick)="open(row)" />
              <p-button appRequiereDeshabilitar="ventas.precio.gestionar" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true" [requiereAyuda]="ui.DELETE" [ariaLabel]="ui.DELETE" (onClick)="remove(row)" />
            </td>
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr><td colspan="8" class="empty-msg">{{ loadError() ? '' : ui.EMPTY }}</td></tr>
        </ng-template>
      </p-table>
    </div>

    <p-dialog [header]="editing() ? ui.EDIT : ui.NEW" [visible]="visible()" (visibleChange)="visible.set($event)"
      [modal]="true" styleClass="dialog-sm">
      <form class="form" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (saveError()) { <p-message severity="error" [text]="saveError()!" role="alert" /> }
        <div class="form-grid form-grid--1">
          @if (editing(); as price) {
            <div class="form-field"><span class="field-label">{{ ui.PRODUCT }}</span><app-producto-label [id]="price.productoId" /></div>
            <div class="form-field"><span class="field-label">{{ ui.UNIT }}</span><span>{{ unitName(price) ?? ui.UNIT_UNKNOWN }}</span></div>
          } @else {
            <app-form-field [label]="ui.PRODUCT" for="pr-producto" [control]="form.controls.productoId" [error]="fields.of('productoId')">
              <app-producto-picker formControlName="productoId" inputId="pr-producto" />
            </app-form-field>
            @if (form.controls.productoId.value !== null) {
              <app-form-field [label]="ui.UNIT" for="pr-unidad" [error]="fields.of('unidadId') ?? fields.of('presentacionId')">
                <app-unidad-picker inputId="pr-unidad" [productoId]="form.controls.productoId.value" uso="venta"
                  (selectionChange)="unit.set($event)" />
              </app-form-field>
            }
          }
          @if (!editing()) {
            <app-form-field [label]="ui.LIST" for="pr-lista" [error]="fields.of('listaId')">
              <p-select inputId="pr-lista" formControlName="listaId" [options]="listOptions()" optionLabel="label" optionValue="id" appendTo="body" />
            </app-form-field>
            <app-form-field [label]="ui.FROM_QUANTITY" for="pr-escala" [hint]="ui.FROM_QUANTITY_HINT" [error]="fields.of('desdeCantidad')">
              <p-inputNumber inputId="pr-escala" formControlName="desdeCantidad" [min]="0" [maxFractionDigits]="4" [useGrouping]="false" />
            </app-form-field>
          }
          <app-form-field [label]="ui.PRICE" for="pr-precio" [control]="form.controls.precio" [messages]="priceMessages" [error]="fields.of('precio')">
            <p-inputNumber inputId="pr-precio" formControlName="precio" mode="currency" currency="USD" locale="en-US"
              [min]="0" [minFractionDigits]="2" [maxFractionDigits]="6" />
          </app-form-field>
          <div class="form-check">
            <p-checkbox inputId="pr-iva" formControlName="incluyeIva" [binary]="true" />
            <label for="pr-iva">{{ ui.INCLUDES_VAT }}</label>
          </div>
          <app-form-field [label]="ui.FROM" for="pr-desde" [control]="form.controls.vigenteDesde" [error]="fields.of('vigenteDesde')">
            <p-datepicker appFechaInicial inputId="pr-desde" formControlName="vigenteDesde" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.TO" for="pr-hasta" [control]="form.controls.vigenteHasta" [error]="fields.of('vigenteHasta')">
            <p-datepicker appFechaInicial inputId="pr-hasta" formControlName="vigenteHasta" dateFormat="dd/mm/yy" [showIcon]="true" [showClear]="true" appendTo="body" />
          </app-form-field>
        </div>
        <button type="submit" class="sr-only">{{ ui.SAVE }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .header-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .muted { color: var(--p-text-muted-color); }
    .stack { display: flex; flex-direction: column; gap: 0.75rem; margin-bottom: 1rem; }
    .num { text-align: right; white-space: nowrap; }
    .actions { white-space: nowrap; }
    .filters { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-bottom: 0.75rem; }
  `,
})
export class PreciosPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ventas = inject(VentaService);
  private readonly products = inject(ProductoCacheService);
  private readonly confirm = inject(ConfirmationService);
  private readonly toast = inject(MessageService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);

  readonly ui = VENTAS_UI.PRICES;
  readonly priceMessages = PRICE_MESSAGES;
  readonly back = VENTAS_UI.COMMON.BACK;
  readonly retry = VENTAS_UI.COMMON.RETRY;
  readonly pageSize = PAGE_SIZE;

  readonly rows = signal<PrecioVenta[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly visible = signal(false);
  readonly editing = signal<PrecioVenta | null>(null);
  readonly units = inject(EquivalenciaCacheService);
  readonly unit = signal<UnidadSeleccion | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);

  private readonly lists = inject(ListaPreciosService);
  readonly priceLists = signal<readonly ListaPrecios[]>([]);
  readonly listOptions = computed(() => [
    { id: 0, label: VENTAS_UI.LISTS.GENERAL },
    ...this.priceLists().map(list => ({ id: list.id, label: list.nombre })),
  ]);
  readonly listFilterOptions = computed(() => [{ id: null as number | null, label: this.ui.ALL_LISTS }, ...this.listOptions()]);
  readonly listFilter = new FormControl<number | null>(null);

  constructor() {
    this.lists.listas().pipe(takeUntilDestroyed()).subscribe({
      next: lists => this.priceLists.set(lists),
      error: (err: UiError) => this.loadError.set(err.userMessage ?? VENTAS_UI.LISTS.LOAD_ERROR),
    });
    this.listFilter.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => { this.first.set(0); this.load(); });
  }

  listName(id: number | undefined): string {
    return this.listOptions().find(list => list.id === (id ?? 0))?.label ?? '';
  }

  goLists(): void { void this.router.navigate(['/ventas/listas-precios']); }

  readonly form = new FormGroup({
    listaId: new FormControl(0, { nonNullable: true }),
    desdeCantidad: new FormControl<number | null>(null),
    productoId: new FormControl<number | null>(null, Validators.required),
    precio: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
    incluyeIva: new FormControl(true, { nonNullable: true }),
    vigenteDesde: new FormControl<Date | null>(null, Validators.required),
    vigenteHasta: new FormControl<Date | null>(null),
  });
  readonly fields = serverFieldErrors([this.form]);

  private idempotencyKey = '';
  private lastSubmitted = '';

  onLazy(event: TableLazyLoadEvent): void {
    this.first.set(event.first ?? 0);
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.ventas.precios(this.first() / PAGE_SIZE, PAGE_SIZE, null, this.listFilter.value).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        this.products.ensure(page.contenido.map(p => p.productoId));
        this.units.ensure(page.contenido.map(p => p.productoId));
        this.rows.set(page.contenido);
        this.total.set(page.total);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.loadError.set(err.userMessage ?? this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  unitName(price: PrecioVenta): string | null {
    const option: OpcionUnidad = price;
    return this.units.optionName(price.productoId, option);
  }

  open(price: PrecioVenta | null = null): void {
    this.editing.set(price);
    this.unit.set(null);
    this.saveError.set(null);
    this.fields.clear();
    this.form.reset({
      listaId: price?.listaId ?? this.listFilter.value ?? 0,
      desdeCantidad: price?.desdeCantidad || null,
      productoId: price?.productoId ?? null,
      precio: price?.precio ?? null,
      incluyeIva: price?.incluyeIva ?? true,
      vigenteDesde: price ? fromIsoDate(price.vigenteDesde) : businessNow(),
      vigenteHasta: price?.vigenteHasta ? fromIsoDate(price.vigenteHasta) : null,
    });
    this.visible.set(true);
  }

  save(): void {
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const unit = this.unit();
    if (!this.editing() && !unit) { this.saveError.set(this.ui.UNIT_NOT_READY); return; }
    const value = this.form.getRawValue();
    const option = unit ? optionBody(unit) : {};
    const change = {
      precio: value.precio!,
      incluyeIva: value.incluyeIva,
      vigenteDesde: toIsoDate(value.vigenteDesde!),
      vigenteHasta: value.vigenteHasta ? toIsoDate(value.vigenteHasta) : null,
    };
    const current = this.editing();
    const scope = {
      ...(value.listaId ? { listaId: value.listaId } : {}),
      ...(value.desdeCantidad ? { desdeCantidad: value.desdeCantidad } : {}),
    };
    const body = JSON.stringify([value.productoId, option, change, scope]);
    if (body !== this.lastSubmitted) {
      this.idempotencyKey = crypto.randomUUID();
      this.lastSubmitted = body;
    }
    const request = current
      ? this.ventas.actualizarPrecio(current.id, current.version, change)
      : this.ventas.crearPrecio({ productoId: value.productoId!, ...option, ...scope, ...change }, this.idempotencyKey);
    this.saving.set(true);
    this.saveError.set(null);
    this.fields.clear();
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.visible.set(false);
        this.lastSubmitted = '';
        this.toast.add({ severity: 'success', summary: this.ui.SAVED });
        this.load();
      },
      error: (err: UiError) => {
        this.saving.set(false);
        const banner = showFieldErrors(this.fields, err, [
          'productoId', 'unidadId', 'presentacionId', 'listaId', 'desdeCantidad', 'precio', 'vigenteDesde', 'vigenteHasta',
        ]);
        this.saveError.set(banner ?? (serverDetail(err) || (err.userMessage ?? this.ui.SAVE_ERROR)));
        if (banner) focusFirstError(this.injector);
      },
    });
  }

  remove(price: PrecioVenta): void {
    this.confirm.confirm({
      header: this.ui.DELETE,
      message: this.ui.DELETE_CONFIRM,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.ui.DELETE,
      rejectLabel: this.ui.CANCEL,
      acceptButtonProps: { severity: 'danger' },
      accept: () => this.ventas.eliminarPrecio(price.id, price.version).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => { this.toast.add({ severity: 'success', summary: this.ui.DELETED }); this.load(); },
        error: (err: UiError) => this.toast.add({ severity: 'error', summary: serverDetail(err) || this.ui.DELETE_ERROR }),
      }),
    });
  }

  goBack(): void { void this.router.navigate(['/ventas/ventas']); }
}
