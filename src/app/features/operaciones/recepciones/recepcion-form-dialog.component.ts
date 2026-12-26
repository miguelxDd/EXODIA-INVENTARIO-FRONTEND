import { ChangeDetectionStrategy, Component, DestroyRef, Injector, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { EMPTY, Subscription, catchError, filter, forkJoin, map, switchMap } from 'rxjs';
import { INVENTARIO_UI, SCAN_UI } from '@core/constants';
import {
  BodegaResponse, CrearRecepcionRequest, OrdenCompra, OrdenCompraResumen, ProductoResponse, RecepcionLineaRequest,
  RecepcionResponse, ScanFeedback, UbicacionResponse, UnidadResponse,
} from '@core/models';
import {
  BodegaService, OrdenCompraService, ProductScanScopeFactory, ProductoService, RecepcionService, ScanHandlerService,
  ScanScopeService, SessionService, UbicacionService, UnidadService,
} from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { ScanScopeBarComponent } from '@shared/components/scan-scope-bar/scan-scope-bar.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { focusFieldAfterRender } from '@shared/utils/focus-field';

const UI = INVENTARIO_UI.RECEPCIONES;

function lineGroup(fb: NonNullableFormBuilder) {
  return fb.group({
    productoId: new FormControl<number | null>(null, Validators.required),
    unidadId: new FormControl<number | null>(null, Validators.required),
    ubicacionId: new FormControl<number | null>(null, Validators.required),
    cantidad: new FormControl<number | null>(null, [Validators.required, Validators.min(0.0001)]),
    precioUnitario: new FormControl<number | null>(null, Validators.min(0)),
    numeroLote: fb.control('', Validators.maxLength(100)),
    fechaVencimiento: new FormControl<Date | null>(null),
  });
}

type LineGroup = ReturnType<typeof lineGroup>;

const toIsoDate = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

@Component({
  selector: 'app-recepcion-form-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, ButtonModule, DatePickerModule, DialogModule, InputNumberModule, InputTextModule,
    MessageModule, SelectModule, TextareaModule, ProductoPickerComponent, TerceroPickerComponent,
    ScanScopeBarComponent, ScanInputDirective,
  ],
  template: `
    <p-dialog
      [header]="ui.NEW_TITLE"
      [(visible)]="visible"
      [modal]="true"
      [closable]="!saving()"
      [draggable]="false"
      [style]="{ width: '72rem', maxWidth: '96vw' }"
    >
      @if (!catalogoAvailable) {
        <p-message severity="warn" [text]="ui.NEEDS_CATALOGO" />
      } @else if (optionsError()) {
        <p-message severity="error" [text]="optionsError()!" />
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()" id="recepcion-form" class="recepcion-form"
          scanInput scanEditableOnly (scanned)="scanHandler.handle($event)">
          <div class="form-grid">
            <div class="form-field">
              <label for="rec-bodega">{{ ui.BODEGA }}</label>
              <p-select
                inputId="rec-bodega"
                formControlName="bodegaId"
                [options]="bodegas()"
                optionLabel="label"
                optionValue="id"
                [placeholder]="ui.BODEGA_PLACEHOLDER"
                [loading]="loadingOptions()"
                [invalid]="invalid('bodegaId')"
                appendTo="body"
              />
              @if (invalid('bodegaId')) { <small class="field-error">{{ common.REQUIRED }}</small> }
            </div>
            <div class="form-field">
              <label for="rec-tipo">{{ ui.TYPE }}</label>
              <p-select
                inputId="rec-tipo"
                formControlName="tipoRecepcion"
                [options]="types"
                optionLabel="label"
                optionValue="value"
                appendTo="body"
              />
            </div>
            @if (isOrderType()) {
              <div class="form-field">
                <label for="rec-orden">{{ ui.ORDER }}</label>
                <p-select
                  inputId="rec-orden"
                  formControlName="ordenId"
                  [options]="orders()"
                  optionLabel="label"
                  optionValue="id"
                  [placeholder]="loadingOrder() ? ui.ORDER_LOADING : ui.ORDER_PLACEHOLDER"
                  [loading]="loadingOrders() || loadingOrder()"
                  [invalid]="invalid('ordenId')"
                  [filter]="true"
                  [emptyMessage]="ui.ORDER_EMPTY"
                  appendTo="body"
                />
                @if (invalid('ordenId')) { <small class="field-error">{{ ui.ORDER_REQUIRED }}</small> }
              </div>
            }
            <div class="form-field">
              <label for="rec-proveedor">{{ ui.SUPPLIER }}</label>
              <app-tercero-picker inputId="rec-proveedor" formControlName="proveedorId" partyRole="PROVEEDOR" />
            </div>
          </div>
          @if (orderError()) { <p-message severity="error" [text]="orderError()!" role="alert" /> }
          @if (order()) { <small class="muted">{{ ui.ORDER_LOCKED }}</small> }
          <div class="form-field">
            <label for="rec-comentarios">{{ ui.COMMENTS }}</label>
            <textarea pTextarea id="rec-comentarios" formControlName="comentarios" rows="2" maxlength="2000"></textarea>
          </div>

          <div class="lines-header">
            <h2>{{ ui.LINES }}</h2>
            @if (!order()) {
              <p-button type="button" [label]="ui.ADD_LINE" icon="pi pi-plus" severity="secondary" size="small" (onClick)="addLine()" />
            }
          </div>
          <app-scan-scope-bar [message]="scanUi.RECEPTION" />
          @if (!locationsReady()) {
            <small class="muted">{{ ui.LOCATION_NEEDS_BODEGA }}</small>
          } @else if (locations().length === 0) {
            <p-message severity="warn" [text]="ui.NO_LOCATIONS" />
          }

          <div formArrayName="lineas" class="lines">
            @for (line of lines.controls; track line; let i = $index) {
              <div class="line" [formGroupName]="i">
                <div class="form-grid">
                  <div class="form-field">
                    <label [for]="'rec-prod-' + i">{{ ui.PRODUCT }}</label>
                    <app-producto-picker [inputId]="'rec-prod-' + i" formControlName="productoId" [invalid]="lineInvalid(line, 'productoId')" />
                  </div>
                  <div class="form-field">
                    <label [for]="'rec-uni-' + i">{{ ui.UNIT }}</label>
                    <p-select [inputId]="'rec-uni-' + i" formControlName="unidadId" [options]="unidades()" optionLabel="label" optionValue="id"
                      [placeholder]="ui.UNIT_PLACEHOLDER" [invalid]="lineInvalid(line, 'unidadId')" appendTo="body" />
                  </div>
                  <div class="form-field">
                    <label [for]="'rec-ubi-' + i">{{ ui.LOCATION }}</label>
                    <p-select [inputId]="'rec-ubi-' + i" formControlName="ubicacionId" [options]="locations()" optionLabel="label" optionValue="id"
                      [placeholder]="ui.LOCATION_PLACEHOLDER" [invalid]="lineInvalid(line, 'ubicacionId')" appendTo="body" />
                  </div>
                  <div class="form-field">
                    <label [for]="'rec-qty-' + i">{{ ui.QUANTITY }}</label>
                    <p-inputNumber [inputId]="'rec-qty-' + i" formControlName="cantidad" [min]="0" [maxFractionDigits]="4"
                      [invalid]="lineInvalid(line, 'cantidad')" />
                    @if (balanceOf(line); as balance) { <small class="muted">{{ ui.ORDER_LINE_HINT }} {{ balance }}</small> }
                    @if (lineInvalid(line, 'cantidad')) {
                      <small class="field-error">{{ balanceOf(line) ? ui.ORDER_QTY_OVER : common.POSITIVE }}</small>
                    }
                  </div>
                  <div class="form-field">
                    <label [for]="'rec-price-' + i">{{ ui.UNIT_PRICE }}</label>
                    <p-inputNumber [inputId]="'rec-price-' + i" formControlName="precioUnitario" [min]="0" [maxFractionDigits]="4" />
                  </div>
                  <div class="form-field">
                    <label [for]="'rec-lot-' + i">{{ ui.LOT }}</label>
                    <input pInputText [id]="'rec-lot-' + i" formControlName="numeroLote" maxlength="100" />
                  </div>
                  <div class="form-field">
                    <label [for]="'rec-exp-' + i">{{ ui.EXPIRY }}</label>
                    <p-datepicker [inputId]="'rec-exp-' + i" formControlName="fechaVencimiento" dateFormat="dd/mm/yy" appendTo="body" />
                  </div>
                  <div class="form-field line-remove">
                    <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true"
                      [ariaLabel]="ui.REMOVE_LINE" [disabled]="lines.length === 1" (onClick)="removeLine(i)" />
                  </div>
                </div>
              </div>
            }
          </div>

          @if (submitError()) { <p-message severity="error" [text]="submitError()!" /> }
        </form>
      }
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="visible.set(false)" />
        <p-button type="button" (onClick)="submit()" [label]="common.SAVE" icon="pi pi-check" [loading]="saving()"
          [disabled]="!catalogoAvailable || !!optionsError()" />
      </ng-template>
    </p-dialog>
  `,
  styles: [`
    .recepcion-form { display: flex; flex-direction: column; gap: 1rem; }
    .lines-header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
    .lines-header h2 { margin: 0; font-size: 1.1rem; }
    .lines { display: flex; flex-direction: column; gap: 0.75rem; }
    .line { border: 1px solid var(--p-content-border-color); border-radius: 8px; padding: 0.75rem; }
    .line-remove { justify-content: flex-end; align-items: flex-end; }
    .muted { color: var(--p-text-muted-color); }
    label { font-weight: 500; font-size: 0.875rem; }
  `],
})
export class RecepcionFormDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly recepciones = inject(RecepcionService);
  private readonly bodegaService = inject(BodegaService);
  private readonly ubicacionService = inject(UbicacionService);
  private readonly unidadService = inject(UnidadService);
  private readonly productoService = inject(ProductoService);
  private readonly ordenService = inject(OrdenCompraService);
  private readonly injector = inject(Injector);
  private readonly scanScopes = inject(ScanScopeService);
  private readonly scanFactory = inject(ProductScanScopeFactory);
  readonly scanHandler = inject(ScanHandlerService);
  readonly scanUi = SCAN_UI.SCOPE;

  readonly visible = model(false);
  readonly orderId = input<number | null>(null);
  readonly created = output<RecepcionResponse>();

  readonly ui = UI;
  readonly common = INVENTARIO_UI.COMMON;
  readonly types = [...UI.TYPES];
  readonly catalogoAvailable = inject(SessionService).canReadCatalog();

  readonly bodegas = signal<(BodegaResponse & { label: string })[]>([]);
  readonly unidades = signal<(UnidadResponse & { label: string })[]>([]);
  readonly locations = signal<(UbicacionResponse & { label: string })[]>([]);
  readonly locationsReady = signal(false);
  readonly loadingOptions = signal(false);
  readonly optionsError = signal<string | null>(null);
  readonly orders = signal<{ id: number; label: string }[]>([]);
  readonly order = signal<OrdenCompra | null>(null);
  readonly loadingOrders = signal(false);
  readonly loadingOrder = signal(false);
  readonly orderError = signal<string | null>(null);
  readonly isOrderType = signal(false);
  readonly saving = signal(false);
  readonly submitError = signal<string | null>(null);

  readonly form = this.fb.group({
    bodegaId: new FormControl<number | null>(null, Validators.required),
    tipoRecepcion: this.fb.control('MANUAL', Validators.required),
    ordenId: new FormControl<number | null>(null),
    proveedorId: new FormControl<number | null>(null),
    comentarios: this.fb.control('', Validators.maxLength(2000)),
    lineas: this.fb.array<LineGroup>([]),
  });
  get lines(): FormArray<LineGroup> { return this.form.controls.lineas; }

  private readonly lineSubscriptions = new Map<LineGroup, Subscription>();
  private idempotencyKey = crypto.randomUUID();
  private lastBody = '';

  constructor() {
    this.scanScopes.bind(
      this.scanFactory.create(product => this.addScanned(product)),
      () => this.visible() && this.catalogoAvailable && !this.optionsError(),
    );
    effect(() => {
      if (this.visible()) untracked(() => this.open());
    });
    this.form.controls.bodegaId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => this.loadLocations(id));
    this.form.controls.tipoRecepcion.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(type => this.onTypeChange(type));
    this.form.controls.ordenId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      if (id != null && id !== this.order()?.id) this.loadOrder(id);
    });
  }

  addLine(): void {
    const group = lineGroup(this.fb);
    this.lines.push(group);
    // The default unit is only a convenience: a failed lookup leaves the field for the user to fill.
    const subscription = group.controls.productoId.valueChanges.pipe(
      filter((id): id is number => id != null && group.controls.unidadId.value == null),
      switchMap(id => this.productoService.obtenerPorId(id).pipe(catchError(() => EMPTY))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(p => { if (group.controls.unidadId.value == null) group.controls.unidadId.setValue(p.unidadBaseId); });
    this.lineSubscriptions.set(group, subscription);
  }

  private addScanned(product: ProductoResponse): ScanFeedback {
    const existing = this.lines.controls.findIndex(line => line.controls.productoId.value === product.id);
    const order = this.order();
    if (order) {
      if (existing < 0) return { severity: 'warn', text: SCAN_UI.SCOPE.NOT_IN_ORDER(product.sku) };
      focusFieldAfterRender(this.injector, `rec-qty-${existing}`);
      return { severity: 'info', text: SCAN_UI.SCOPE.ORDER_LINE(product.sku) };
    }
    if (existing >= 0) {
      const quantity = (this.lines.at(existing).controls.cantidad.value ?? 0) + 1;
      this.lines.at(existing).controls.cantidad.setValue(quantity);
      focusFieldAfterRender(this.injector, `rec-qty-${existing}`);
      return { severity: 'success', text: SCAN_UI.SCOPE.INCREASED(product.sku, quantity) };
    }
    let index = this.lines.controls.findIndex(line => line.controls.productoId.value === null);
    if (index < 0) { this.addLine(); index = this.lines.length - 1; }
    this.lines.at(index).patchValue({ unidadId: product.unidadBaseId, productoId: product.id, cantidad: 1 });
    focusFieldAfterRender(this.injector, `rec-qty-${index}`);
    return { severity: 'success', text: SCAN_UI.SCOPE.ADDED(product.sku) };
  }

  removeLine(index: number): void {
    if (this.lines.length <= 1) return;
    this.releaseLine(this.lines.at(index));
    this.lines.removeAt(index);
  }

  private releaseLine(group: LineGroup): void {
    this.lineSubscriptions.get(group)?.unsubscribe();
    this.lineSubscriptions.delete(group);
  }

  private clearLines(): void {
    this.lines.controls.forEach(group => this.releaseLine(group));
    this.lines.clear();
  }

  invalid(name: 'bodegaId' | 'ordenId'): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  lineInvalid(line: LineGroup, name: keyof LineGroup['controls']): boolean {
    const c = line.controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  balanceOf(line: LineGroup): number | null {
    const order = this.order();
    if (!order) return null;
    return order.lineas.find(l => l.productoId === line.controls.productoId.value)?.saldo ?? null;
  }

  submit(): void {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    if (this.isOrderType() && (this.form.controls.ordenId.value == null || !this.order())) {
      this.submitError.set(this.loadingOrder() ? UI.ORDER_LOADING : UI.ORDER_REQUIRED);
      return;
    }
    if (this.form.invalid || this.lines.length === 0) {
      this.submitError.set(this.lines.length === 0 ? UI.MIN_LINES : null);
      return;
    }
    const body = this.buildRequest();
    const serialized = JSON.stringify(body);
    // A retry of the same payload reuses the key; edited data is a new command.
    if (serialized !== this.lastBody) {
      this.idempotencyKey = crypto.randomUUID();
      this.lastBody = serialized;
    }
    this.saving.set(true);
    this.submitError.set(null);
    this.recepciones.crear(body, this.idempotencyKey).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: recepcion => {
        this.saving.set(false);
        this.visible.set(false);
        this.created.emit(recepcion);
      },
      error: err => {
        this.saving.set(false);
        this.submitError.set(err?.status === 400 && err.userMessage ? err.userMessage : inventarioErrorMessage(err, UI.CREATE_ERROR));
      },
    });
  }

  private buildRequest(): CrearRecepcionRequest {
    const v = this.form.getRawValue();
    const lineas: RecepcionLineaRequest[] = v.lineas.map(l => ({
      productoId: l.productoId!,
      unidadId: l.unidadId!,
      ubicacionId: l.ubicacionId!,
      cantidad: l.cantidad!,
      precioUnitario: l.precioUnitario ?? undefined,
      numeroLote: l.numeroLote.trim() || undefined,
      fechaVencimiento: l.fechaVencimiento ? toIsoDate(l.fechaVencimiento) : undefined,
    }));
    return {
      bodegaId: v.bodegaId!,
      tipoRecepcion: v.tipoRecepcion,
      referenciaOrigenId: this.isOrderType() ? v.ordenId ?? undefined : undefined,
      proveedorId: v.proveedorId ?? undefined,
      comentarios: v.comentarios.trim() || undefined,
      lineas,
    };
  }

  private open(): void {
    const fixedOrderId = this.orderId();
    this.form.reset({ tipoRecepcion: fixedOrderId != null ? 'ORDEN_COMPRA' : 'MANUAL' }, { emitEvent: false });
    this.form.controls.proveedorId.enable({ emitEvent: false });
    this.form.controls.tipoRecepcion[fixedOrderId != null ? 'disable' : 'enable']({ emitEvent: false });
    this.order.set(null);
    this.orders.set([]);
    this.orderError.set(null);
    this.isOrderType.set(fixedOrderId != null);
    this.clearLines();
    this.addLine();
    this.locations.set([]);
    this.locationsReady.set(false);
    this.submitError.set(null);
    this.optionsError.set(null);
    this.idempotencyKey = crypto.randomUUID();
    this.lastBody = '';
    if (!this.catalogoAvailable) return;
    if (fixedOrderId != null) this.loadOrder(fixedOrderId);
    this.loadingOptions.set(true);
    forkJoin({ bodegas: this.bodegaService.listar(), unidades: this.unidadService.listar() })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: ({ bodegas, unidades }) => {
          this.bodegas.set(bodegas.map(b => ({ ...b, label: `${b.codigo} · ${b.nombre}` })));
          this.unidades.set(unidades.map(u => ({ ...u, label: `${u.codigo} · ${u.nombre}` })));
          this.loadingOptions.set(false);
        },
        error: err => {
          this.loadingOptions.set(false);
          this.optionsError.set(inventarioErrorMessage(err, UI.LOAD_OPTIONS_ERROR));
        },
      });
  }

  private onTypeChange(type: string): void {
    const isOrder = type === 'ORDEN_COMPRA';
    this.isOrderType.set(isOrder);
    this.orderError.set(null);
    if (isOrder) { this.loadOrders(); return; }
    this.releaseOrder();
  }

  private loadOrders(): void {
    this.loadingOrders.set(true);
    forkJoin(['APROBADA', 'PARCIAL'].map(estado =>
      this.ordenService.listar({ estado: estado as 'APROBADA' | 'PARCIAL', tamano: 100 })))
      .pipe(map(pages => pages.flatMap(page => page.contenido)), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: list => {
          this.orders.set(list.map(o => ({ id: o.id, label: this.orderLabel(o) })));
          this.loadingOrders.set(false);
        },
        error: () => {
          this.loadingOrders.set(false);
          this.orderError.set(UI.ORDER_LIST_ERROR);
        },
      });
  }

  private orderLabel(o: OrdenCompraResumen): string {
    return `${o.numero} · ${UI.ORDER_STATES[o.estado] ?? o.estado} · ${UI.ORDER_BALANCE} ${o.saldoPendiente}`;
  }

  private loadOrder(id: number): void {
    this.loadingOrder.set(true);
    this.orderError.set(null);
    this.ordenService.obtener(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => {
        this.loadingOrder.set(false);
        if (order.lineas.every(l => l.saldo <= 0)) {
          this.orderError.set(UI.ORDER_NOTHING_PENDING);
          return;
        }
        this.applyOrder(order);
      },
      error: () => {
        this.loadingOrder.set(false);
        this.orderError.set(UI.ORDER_LOAD_ERROR);
      },
    });
  }

  private applyOrder(order: OrdenCompra): void {
    this.order.set(order);
    if (!this.orders().some(o => o.id === order.id)) {
      this.orders.update(list => [...list, { id: order.id, label: order.numero }]);
    }
    this.form.controls.ordenId.setValue(order.id, { emitEvent: false });
    this.form.controls.proveedorId.setValue(order.proveedorId);
    this.form.controls.proveedorId.disable({ emitEvent: false });
    this.form.controls.bodegaId.setValue(order.bodegaDestinoId);
    this.clearLines();
    for (const line of order.lineas.filter(l => l.saldo > 0)) {
      this.addLine();
      const group = this.lines.at(this.lines.length - 1);
      group.controls.productoId.setValue(line.productoId);
      group.controls.productoId.disable({ emitEvent: false });
      group.controls.cantidad.setValue(line.saldo);
      group.controls.cantidad.addValidators(Validators.max(line.saldo));
      group.controls.precioUnitario.setValue(line.precioUnitario);
    }
  }

  private releaseOrder(): void {
    if (!this.order() && this.form.controls.ordenId.value == null) return;
    this.order.set(null);
    this.form.controls.ordenId.setValue(null, { emitEvent: false });
    this.form.controls.proveedorId.enable({ emitEvent: false });
    this.form.controls.proveedorId.setValue(null);
    this.clearLines();
    this.addLine();
  }

  private loadLocations(bodegaId: number | null): void {
    this.locations.set([]);
    this.lines.controls.forEach(l => l.controls.ubicacionId.setValue(null));
    this.locationsReady.set(bodegaId != null);
    if (bodegaId == null) return;
    this.ubicacionService.listarPorBodega(bodegaId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.locations.set(list.map(u => ({ ...u, label: `${u.codigo} · ${u.nombre}` }))),
      error: err => this.optionsError.set(inventarioErrorMessage(err, UI.LOAD_OPTIONS_ERROR)),
    });
  }
}
