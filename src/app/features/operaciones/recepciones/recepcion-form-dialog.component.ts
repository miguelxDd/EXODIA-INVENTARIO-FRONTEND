import { ChangeDetectionStrategy, Component, computed, DestroyRef, Injector, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl, FormArray, FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators,
} from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { EMPTY, Subject, Subscription, catchError, filter, forkJoin, map, of, switchMap } from 'rxjs';
import { CATALOGO_UI, COMPRAS_UI, INSPECCION_UI, INVENTARIO_UI, RESPALDO_UI, SCAN_UI, FORM_UI, } from '@core/constants';
import {
  BodegaResponse, CrearRecepcionRequest, LineaOrdenCompra, OrdenCompra, OrdenCompraResumen, ProductoResponse, RecepcionLineaRequest,
  DevolucionPorRecibir, RecepcionResponse, ScanFeedback, UnidadResponse, PaisMh
} from '@core/models';
import { isReceivable } from '@features/compras/ordenes/orden-utils';
import {
  InspeccionService, OrdenCompraService, ProductScanScopeFactory, ProductoService, RecepcionService, ScanHandlerService, ScopeOptionsService,
  ScanScopeService, SessionService, UbicacionService, UnidadService, CatalogoMhService,
} from '@core/services';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { baseEquivalence, quantityText, roundQuantity } from '@core/utils/unidad-opcion';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { Gs1Data } from '@core/utils/gs1';
import { gs1Summary, withSummary } from '@core/utils/gs1-summary';
import { toIsoDate, toLocalDate } from './recepcion-dates';
import { RecepcionLotFieldComponent } from './recepcion-lot-field.component';
import { RecepcionReturnSaleComponent, ReturnedSale } from './recepcion-return-sale.component';
import { RecepcionWasteFieldsComponent } from './recepcion-waste-fields.component';
import { DestinationLocationComponent } from '../../inventario/movimientos/destination-location.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { ScanScopeBarComponent } from '@shared/components/scan-scope-bar/scan-scope-bar.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { focusFieldAfterRender } from '@shared/utils/focus-field';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { warehouseOptions } from '@core/utils/warehouse-branch';
import { DestinationFilter } from '@features/inventario/movimientos/destination-location.component';
import { DocumentoRespaldoComponent } from '@shared/components/documento-respaldo/documento-respaldo.component';
import { respaldoForm, respaldoRequest } from '@shared/components/documento-respaldo/respaldo-form';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';

const UI = INVENTARIO_UI.RECEPCIONES;
const ANY_ZONE: readonly DestinationFilter[] = [{}];
const QUARANTINE_ZONE: readonly DestinationFilter[] = [{ tipoZona: 'CUARENTENA' }];

function lineGroup(fb: NonNullableFormBuilder) {
  return fb.group({
    productoId: new FormControl<number | null>(null, Validators.required),
    unidadId: new FormControl<number | null>(null, Validators.required),
    ubicacionId: new FormControl<number | null>(null, Validators.required),
    cantidad: new FormControl<number | null>(null, [Validators.required, Validators.min(0.0001)]),
    precioUnitario: new FormControl<number | null>(null, Validators.min(0)),
    numeroLote: fb.control('', Validators.maxLength(100)),
    fechaVencimiento: new FormControl<Date | null>(null),
    codigoBarras: fb.control('', Validators.maxLength(100)),
    codigoNuevo: fb.control(false),
    numeroSerie: fb.control('', Validators.maxLength(100)),
    infoGarantia: fb.control('', Validators.maxLength(500)),
    paisOrigenCodigo: fb.control<string | null>(null),
    proveedorId: new FormControl<number | null>(null),
    cantidadMerma: new FormControl<number | null>(null, [Validators.min(0), withinQuantity]),
    aplicarMermaSugerida: fb.control(false),
  });
}

function withinQuantity(control: AbstractControl): ValidationErrors | null {
  const received: number | null | undefined = control.parent?.get('cantidad')?.value;
  return control.value != null && received != null && control.value > received ? { max: true } : null;
}

type LineGroup = ReturnType<typeof lineGroup>;

// Inventory receives by product: lines that repeat one add up their balance in the base unit.
const receivableByProduct = (order: OrdenCompra): LineaOrdenCompra[] => {
  const byProduct = new Map<number, LineaOrdenCompra>();
  for (const line of order.lineas.filter(l => l.saldo > 0 && isReceivable(l))) {
    const former = byProduct.get(line.productoId!);
    if (!former) {
      byProduct.set(line.productoId!, line);
      continue;
    }
    const balance = (former.saldoBase ?? former.saldo) + (line.saldoBase ?? line.saldo);
    const total = Math.round(balance * 1e6) / 1e6;
    byProduct.set(line.productoId!, { ...former, saldo: total, saldoBase: total, factor: 1 });
  }
  return [...byProduct.values()];
};

@Component({
  selector: 'app-recepcion-form-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormFieldComponent, FormSectionComponent, 
    ReactiveFormsModule, ButtonModule, DatePickerModule, FechaInicialDirective, DialogModule, InputNumberModule, InputTextModule,
    MessageModule, SelectModule, TextareaModule, ProductoPickerComponent, TerceroPickerComponent,
    ScanScopeBarComponent, ScanInputDirective, DocumentoRespaldoComponent, CheckboxModule,
    RecepcionLotFieldComponent, RecepcionReturnSaleComponent, RecepcionWasteFieldsComponent, DestinationLocationComponent,
  ],
  template: `
    <p-dialog
      [header]="ui.NEW_TITLE"
      [(visible)]="visible"
      [modal]="true"
      [closable]="!saving()"
      [draggable]="false"
      styleClass="dialog-xl"
    >
      @if (!catalogoAvailable) {
        <p-message severity="warn" [text]="ui.NEEDS_CATALOGO" />
      } @else if (optionsError()) {
        <p-message severity="error" [text]="optionsError()!" />
        <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" size="small" (onClick)="retryOptions()" />
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()" id="recepcion-form" class="form" novalidate
          scanInput scanEditableOnly (scanned)="onScanned($event)">
          @if (submitError()) { <p-message class="form-alert" severity="error" [text]="submitError()!" /> }
          <app-form-section heading="Datos de la recepción">
            <div class="form-grid form-grid--3">
              <app-form-field [label]="ui.BODEGA" for="rec-bodega" [error]="errors.of('bodegaId')" [control]="form.controls.bodegaId" [hint]="destinationHint()">
                <p-select inputId="rec-bodega" formControlName="bodegaId" [options]="bodegas()" optionLabel="label" optionValue="id"
                  [placeholder]="ui.BODEGA_PLACEHOLDER" [loading]="loadingOptions()" appendTo="body" />
              </app-form-field>
              <app-form-field [label]="ui.TYPE" for="rec-tipo" [error]="errors.of('tipoRecepcion')">
                <p-select inputId="rec-tipo" formControlName="tipoRecepcion" [options]="types" optionLabel="label" optionValue="value" appendTo="body" />
              </app-form-field>
              @if (isOrderType()) {
                <app-form-field [label]="ui.ORDER" for="rec-orden" [error]="errors.of('referenciaOrigenId')" [control]="form.controls.ordenId" [messages]="{ required: ui.ORDER_REQUIRED }" [hint]="order() ? ui.ORDER_LOCKED : null">
                  <p-select inputId="rec-orden" formControlName="ordenId" [options]="orders()" optionLabel="label" optionValue="id"
                    [placeholder]="loadingOrder() ? ui.ORDER_LOADING : ui.ORDER_PLACEHOLDER" [loading]="loadingOrders() || loadingOrder()"
                    [filter]="true" [emptyMessage]="ui.ORDER_EMPTY" appendTo="body" />
                </app-form-field>
              }
              @if (isReturnType() && returnToReceive(); as pending) {
                <p-message severity="info" [text]="ui.RECEIVING_RETURN(pending.numero, pending.ventaNumero)" />
              } @else if (isReturnType()) {
                <app-recepcion-return-sale (chosen)="onSaleChosen($event)" />
              } @else {
                <app-form-field [label]="ui.SUPPLIER" for="rec-proveedor" [error]="errors.of('proveedorId')">
                  <app-tercero-picker inputId="rec-proveedor" formControlName="proveedorId" partyRole="PROVEEDOR" />
                </app-form-field>
              }
              <app-form-field class="span-full" [label]="ui.COMMENTS" for="rec-comentarios" [error]="errors.of('comentarios')" [control]="form.controls.comentarios">
                <textarea pTextarea id="rec-comentarios" formControlName="comentarios" rows="2" maxlength="2000"></textarea>
              </app-form-field>
            </div>
            @if (orderError()) { <p-message severity="error" [text]="orderError()!" role="alert" /> }
          </app-form-section>

          <app-form-section [heading]="ui.LINES">
            @if (!order()) {
              <p-button sectionActions type="button" [label]="ui.ADD_LINE" icon="pi pi-plus" severity="secondary" size="small" (onClick)="addLine()" />
            }
            <app-scan-scope-bar [message]="scanUi.RECEPTION" />
            @if (warehouseId() === null) {
              <small class="field-hint">{{ ui.LOCATION_NEEDS_BODEGA }}</small>
            } @else if (noLocations()) {
              <p-message severity="warn" [text]="ui.NO_LOCATIONS" />
            }
            <div formArrayName="lineas" class="form-lines">
              @for (line of lines.controls; track line; let i = $index) {
              <div class="form-line" [formGroupName]="i">
                <div class="form-line-header">
                  <strong>{{ formUi.LINE(i + 1) }}</strong>
                  <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true"
                    [ariaLabel]="ui.REMOVE_LINE" [disabled]="lines.length === 1" (onClick)="removeLine(i)" />
                </div>
                <div class="form-grid form-grid--4">
                  <app-form-field [label]="ui.PRODUCT" [for]="'rec-prod-' + i" [error]="errors.of('lineas.' + i + '.productoId')" [control]="line.controls.productoId">
                    <app-producto-picker [inputId]="'rec-prod-' + i" formControlName="productoId" />
                  </app-form-field>
                  <app-form-field [label]="ui.UNIT" [for]="'rec-uni-' + i" [error]="errors.of('lineas.' + i + '.unidadId')" [control]="line.controls.unidadId">
                    <p-select [inputId]="'rec-uni-' + i" formControlName="unidadId" [options]="unidades()" optionLabel="label" optionValue="id"
                      [placeholder]="ui.UNIT_PLACEHOLDER" appendTo="body" />
                  </app-form-field>
                  <app-form-field [label]="ui.LOCATION" [for]="'rec-ubi-' + i" [error]="errors.of('lineas.' + i + '.ubicacionId')" [control]="line.controls.ubicacionId">
                    <app-destination-location [inputId]="'rec-ubi-' + i" [control]="line.controls.ubicacionId" [bodegaId]="warehouseId()"
                      [label]="ui.LOCATION" [placeholder]="ui.LOCATION_PLACEHOLDER" [needsWarehouse]="ui.LOCATION_NEEDS_BODEGA"
                      [emptyText]="ui.NO_LOCATIONS" [hint]="false" [filters]="inQuarantine(line) ? quarantineZone : anyZone" />
                    @if (inQuarantine(line)) { <small class="field-hint">{{ quarantineHint }}</small> }
                  </app-form-field>
                  <app-form-field [label]="ui.QUANTITY" [for]="'rec-qty-' + i" [error]="errors.of('lineas.' + i + '.cantidad')" [control]="line.controls.cantidad" [messages]="{ required: common.POSITIVE, min: common.POSITIVE, max: isReturnType() ? ui.RETURN_QTY_OVER : ui.ORDER_QTY_OVER }" [hint]="balanceHint(line)">
                    <p-inputNumber [inputId]="'rec-qty-' + i" formControlName="cantidad" [min]="0" [maxFractionDigits]="6" />
                  </app-form-field>
                  @if (!isOrderType()) {
                    <app-form-field [label]="ui.UNIT_PRICE" [for]="'rec-price-' + i" [error]="errors.of('lineas.' + i + '.precioUnitario')" [control]="line.controls.precioUnitario">
                      <p-inputNumber [inputId]="'rec-price-' + i" formControlName="precioUnitario" [min]="0" [maxFractionDigits]="6" />
                    </app-form-field>
                  }
                  <app-form-field [label]="ui.LOT" [for]="'rec-lot-' + i" [error]="errors.of('lineas.' + i + '.numeroLote')" [control]="line.controls.numeroLote">
                    <app-recepcion-lot-field [inputId]="'rec-lot-' + i" [lot]="line.controls.numeroLote"
                      [expiry]="line.controls.fechaVencimiento" [product]="line.controls.productoId" />
                  </app-form-field>
                  <app-form-field [label]="ui.EXPIRY" [for]="'rec-exp-' + i" [error]="errors.of('lineas.' + i + '.fechaVencimiento')">
                    <p-datepicker appFechaInicial [inputId]="'rec-exp-' + i" formControlName="fechaVencimiento" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" />
                  </app-form-field>
                  @if (!inQuarantine(line)) {
                    <app-recepcion-waste-fields [line]="line.controls" [index]="i" [bodegaId]="warehouseId()" [unit]="unitName(line)"
                      [error]="errors.of('lineas.' + i + '.cantidadMerma')" />
                  }
                </div>
                <details class="more">
                  <summary>{{ ui.MORE }}</summary>
                  <div class="form-grid form-grid--3">
                    <app-form-field [label]="ui.BARCODE" [for]="'rec-code-' + i" [error]="errors.of('lineas.' + i + '.codigoBarras')" [control]="line.controls.codigoBarras" [hint]="ui.BARCODE_HINT">
                      <input pInputText [id]="'rec-code-' + i" formControlName="codigoBarras" maxlength="100" autocomplete="off" />
                    </app-form-field>
                    <div class="form-check">
                      <p-checkbox [inputId]="'rec-new-' + i" formControlName="codigoNuevo" [binary]="true" />
                      <label [for]="'rec-new-' + i">{{ ui.NEW_CODE }}</label>
                    </div>
                    <app-form-field [label]="ui.SERIAL" [for]="'rec-serial-' + i" [error]="errors.of('lineas.' + i + '.numeroSerie')" [control]="line.controls.numeroSerie">
                      <input pInputText [id]="'rec-serial-' + i" formControlName="numeroSerie" maxlength="100" autocomplete="off" />
                    </app-form-field>
                    <app-form-field [label]="ui.WARRANTY" [for]="'rec-warranty-' + i" [error]="errors.of('lineas.' + i + '.infoGarantia')" [control]="line.controls.infoGarantia">
                      <input pInputText [id]="'rec-warranty-' + i" formControlName="infoGarantia" maxlength="500" autocomplete="off" />
                    </app-form-field>
                    <app-form-field [label]="ui.ORIGIN_COUNTRY" [for]="'rec-country-' + i" [error]="errors.of('lineas.' + i + '.paisOrigenCodigo')"
                      [hint]="countriesError() ? ui.ORIGIN_COUNTRY_ERROR : ''">
                      <p-select [inputId]="'rec-country-' + i" formControlName="paisOrigenCodigo" [options]="countries()"
                        optionLabel="nombre" optionValue="codigo" [filter]="true" filterBy="nombre" [showClear]="true"
                        [placeholder]="ui.ORIGIN_COUNTRY_PLACEHOLDER" [virtualScroll]="true" [virtualScrollItemSize]="38" appendTo="body" />
                    </app-form-field>
                    <app-form-field [label]="ui.LINE_SUPPLIER" [for]="'rec-line-supplier-' + i" [error]="errors.of('lineas.' + i + '.proveedorId')">
                      <app-tercero-picker [inputId]="'rec-line-supplier-' + i" formControlName="proveedorId" partyRole="PROVEEDOR" />
                    </app-form-field>
                  </div>
                </details>
              </div>
              }
            </div>
          </app-form-section>

          <app-form-section [heading]="respaldoUi.HEADING">
            <app-documento-respaldo [form]="respaldo" idPrefix="rec" [server]="errors" />
          </app-form-section>
        </form>
      }
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="visible.set(false)" />
        <p-button type="button" (onClick)="submit()" [label]="common.SAVE" icon="pi pi-check" [loading]="saving()"
          [disabled]="!catalogoAvailable || !!optionsError()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .more { margin-top: 0.5rem; }
    .more summary { cursor: pointer; }
    .more .form-grid { margin-top: 0.75rem; }
  `,
})
export class RecepcionFormDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  readonly formUi = FORM_UI;
  private readonly recepciones = inject(RecepcionService);
  private readonly scopeOptions = inject(ScopeOptionsService);
  private readonly ubicacionService = inject(UbicacionService);
  private readonly unidadService = inject(UnidadService);
  private readonly productoService = inject(ProductoService);
  private readonly ordenService = inject(OrdenCompraService);
  private readonly inspectionService = inject(InspeccionService);
  private readonly quarantine = signal<ReadonlySet<number>>(new Set());
  protected readonly anyZone = ANY_ZONE;
  protected readonly quarantineZone = QUARANTINE_ZONE;
  protected readonly quarantineHint = INSPECCION_UI.RECEIPT_HINT;
  private readonly injector = inject(Injector);
  private readonly scanScopes = inject(ScanScopeService);
  private readonly scanFactory = inject(ProductScanScopeFactory);
  readonly scanHandler = inject(ScanHandlerService);
  readonly scanUi = SCAN_UI.SCOPE;

  readonly visible = model(false);
  readonly orderId = input<number | null>(null);
  readonly returnToReceive = input<DevolucionPorRecibir | null>(null);
  readonly created = output<RecepcionResponse>();

  readonly ui = UI;
  private readonly catalogMh = inject(CatalogoMhService);
  readonly countries = signal<PaisMh[]>([]);
  readonly countriesError = signal(false);
  readonly common = INVENTARIO_UI.COMMON;
  readonly types = [...UI.TYPES];
  readonly catalogoAvailable = inject(SessionService).can('catalogo.producto.consultar');

  readonly bodegas = signal<(BodegaResponse & { label: string })[]>([]);
  readonly unidades = signal<(UnidadResponse & { label: string })[]>([]);
  readonly warehouseId = signal<number | null>(null);
  readonly noLocations = signal(false);
  private readonly locationProbe = new Subject<number | null>();
  readonly loadingOptions = signal(false);
  readonly optionsError = signal<string | null>(null);
  readonly orders = signal<{ id: number; label: string }[]>([]);
  readonly order = signal<OrdenCompra | null>(null);
  readonly loadingOrders = signal(false);
  readonly loadingOrder = signal(false);
  readonly destinationHint = computed(() => {
    const destination = this.order()?.bodegaDestinoId;
    return destination != null && destination === this.warehouseId() ? COMPRAS_UI.RECEIPT.DESTINATION_HINT : null;
  });
  readonly orderError = signal<string | null>(null);
  readonly isOrderType = signal(false);
  readonly isReturnType = signal(false);
  readonly respaldoUi = RESPALDO_UI;
  readonly respaldo = respaldoForm();
  readonly saving = signal(false);
  readonly submitError = signal<string | null>(null);

  readonly form = this.fb.group({
    bodegaId: new FormControl<number | null>(null, Validators.required),
    tipoRecepcion: this.fb.control('MANUAL', Validators.required),
    ordenId: new FormControl<number | null>(null),
    ventaId: new FormControl<number | null>(null),
    proveedorId: new FormControl<number | null>(null),
    comentarios: this.fb.control('', Validators.maxLength(2000)),
    lineas: this.fb.array<LineGroup>([]),
  });
  get lines(): FormArray<LineGroup> { return this.form.controls.lineas; }
  readonly errors = serverFieldErrors([this.form, this.respaldo], { ordenId: 'referenciaOrigenId' });

  private readonly lineSubscriptions = new Map<LineGroup, Subscription>();
  private idempotencyKey = crypto.randomUUID();
  private lastBody = '';
  private saleLines = false;

  private loadCountries(): void {
    this.countriesError.set(false);
    this.catalogMh.paises().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.countries.set(list),
      error: () => this.countriesError.set(true),
    });
  }

  constructor() {
    this.loadCountries();
    // Only tells an empty warehouse apart; each line searches its own location.
    this.locationProbe.pipe(
      switchMap(bodegaId => bodegaId == null ? EMPTY : this.ubicacionService.buscar({ bodegaId, page: 0, size: 1 })
        .pipe(catchError(() => EMPTY))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(page => this.noLocations.set(page.totalElementos === 0));
    this.scanScopes.bind(
      this.scanFactory.create((product, data) => this.addScanned(product, data)),
      () => this.visible() && this.catalogoAvailable && !this.optionsError(),
    );
    effect(() => {
      if (this.visible()) untracked(() => {
        if (this.countriesError()) this.loadCountries();
        this.open();
      });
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
    subscription.add(group.controls.cantidad.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => group.controls.cantidadMerma.updateValueAndValidity()));
    this.lineSubscriptions.set(group, subscription);
  }

  private addScanned(product: ProductoResponse, data?: Gs1Data): ScanFeedback {
    const presentation = product.presentacion;
    if (presentation && !presentation.activo) {
      return { severity: 'warn', text: SCAN_UI.SCOPE.INACTIVE(`${product.sku} · ${presentation.nombre}`) };
    }
    const batch = data?.batch;
    const lot = {
      ...(batch !== undefined && { numeroLote: batch }),
      ...(data?.expiry !== undefined && { fechaVencimiento: toLocalDate(data.expiry) }),
    };
    const loaded = gs1Summary(data);
    const sameLot = (line: LineGroup): boolean => batch === undefined || line.controls.numeroLote.value.trim() === batch;
    const order = this.order();
    if (order) {
      const own = this.lines.controls.filter(line => line.controls.productoId.value === product.id);
      if (!own.length) return { severity: 'warn', text: SCAN_UI.SCOPE.NOT_IN_ORDER(product.sku) };
      const target = own.find(sameLot) ?? own.find(line => !line.controls.numeroLote.value.trim());
      focusFieldAfterRender(this.injector, `rec-qty-${this.lines.controls.indexOf(target ?? own[0])}`);
      if (!target) return { severity: 'warn', text: SCAN_UI.GS1.BATCH_CONFLICT(product.sku, batch!) };
      target.patchValue(lot);
      return withSummary({ severity: 'info', text: SCAN_UI.SCOPE.ORDER_LINE(product.sku) }, loaded);
    }
    // A read counts in the base unit, so a line captured in another unit is left alone.
    let index = this.lines.controls.findIndex(line => line.controls.productoId.value === product.id
      && (line.controls.unidadId.value ?? product.unidadBaseId) === product.unidadBaseId
      // A line without quantity yet takes the batch; another batch gets its own line.
      && (sameLot(line) || (line.controls.cantidad.value === null && !line.controls.numeroLote.value.trim())));
    const added = index < 0;
    if (added) index = this.lines.controls.findIndex(line => line.controls.productoId.value === null);
    if (index < 0) { this.addLine(); index = this.lines.length - 1; }
    const line = this.lines.at(index);
    const read = data?.quantity ?? presentation?.factor ?? 1;
    const total = added ? read : roundQuantity((line.controls.cantidad.value ?? 0) + read);
    line.patchValue({ unidadId: product.unidadBaseId, productoId: product.id, cantidad: total, ...lot });
    focusFieldAfterRender(this.injector, `rec-qty-${index}`);
    if (presentation) {
      const unit = this.unidades().find(u => u.id === product.unidadBaseId)?.nombre ?? CATALOGO_UI.UNIT_PICKER.BASE_FALLBACK;
      return withSummary({
        severity: 'success',
        text: SCAN_UI.SCOPE.PRESENTATION_ADDED(product.sku, presentation.nombre, quantityText(read, unit), total),
      }, loaded);
    }
    const plain = added && read === 1 ? SCAN_UI.SCOPE.ADDED(product.sku) : SCAN_UI.SCOPE.INCREASED(product.sku, total);
    return withSummary({ severity: 'success', text: plain }, loaded);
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

  balanceOf(line: LineGroup): number | null {
    const order = this.order();
    if (!order) return null;
    const found = this.orderLine(line);
    return found ? found.saldoBase ?? found.saldo : null;
  }

  // «Saldo pendiente: 48 Unidad», plus how the order captured it when it was in another unit.
  balanceHint(line: LineGroup): string | null {
    const found = this.orderLine(line);
    if (!found) return null;
    const unit = this.unidades().find(u => u.id === found.unidadBaseId)?.nombre;
    const hint = `${UI.ORDER_LINE_HINT} ${quantityText(found.saldoBase ?? found.saldo, unit)}`;
    const equivalence = baseEquivalence({ cantidad: found.saldo, factor: found.factor, cantidadBase: found.saldoBase },
      unit ?? null);
    return equivalence ? `${hint}. ${UI.ORDER_REFERENCE(quantityText(found.saldo, found.unidadNombre), equivalence)}` : hint;
  }

  private orderLine(line: LineGroup): LineaOrdenCompra | undefined {
    const order = this.order();
    return order ? receivableByProduct(order).find(l => l.productoId === line.controls.productoId.value) : undefined;
  }

  submit(): void {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    if (this.isOrderType() && (this.form.controls.ordenId.value == null || !this.order())) {
      this.submitError.set(this.loadingOrder() ? UI.ORDER_LOADING : UI.ORDER_REQUIRED);
      return;
    }
    this.respaldo.markAllAsTouched();
    if (this.form.invalid || this.respaldo.invalid || this.lines.length === 0) {
      this.submitError.set(this.lines.length === 0 ? UI.MIN_LINES : null);
      focusFirstError(this.injector);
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
    this.errors.clear();
    this.recepciones.crear(body, this.idempotencyKey).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: recepcion => {
        this.saving.set(false);
        this.visible.set(false);
        this.created.emit(recepcion);
      },
      error: err => {
        this.saving.set(false);
        // A 409 applied nothing, and the key may have been discarded: the next attempt is a new command.
        if (err.status === 409) this.lastBody = '';
        this.submitError.set(inventarioErrorMessage(err, UI.CREATE_ERROR));
        if (this.errors.show(err)) focusFirstError(this.injector);
      },
    });
  }

  private buildRequest(): CrearRecepcionRequest {
    const v = this.form.getRawValue();
    const lineas: RecepcionLineaRequest[] = v.lineas.map(l => ({
      productoId: l.productoId!,
      unidadId: l.unidadId!,
      ubicacionId: l.ubicacionId ?? undefined,
      cantidad: l.cantidad!,
      // The cost of an order is set by the order; a price typed before choosing it is not sent.
      precioUnitario: this.isOrderType() ? undefined : l.precioUnitario ?? undefined,
      numeroLote: l.numeroLote.trim() || undefined,
      fechaVencimiento: l.fechaVencimiento ? toIsoDate(l.fechaVencimiento) : undefined,
      codigoBarras: l.codigoBarras.trim() || undefined,
      codigoNuevo: l.codigoBarras.trim() && l.codigoNuevo ? true : undefined,
      numeroSerie: l.numeroSerie.trim() || undefined,
      infoGarantia: l.infoGarantia.trim() || undefined,
      paisOrigenCodigo: l.paisOrigenCodigo ?? undefined,
      proveedorId: l.proveedorId ?? undefined,
      cantidadMerma: this.quarantine().has(l.productoId!) ? undefined : l.cantidadMerma || undefined,
      // An explicit zero means no waste, so the suggestion only fills an empty field.
      aplicarMermaSugerida: !this.quarantine().has(l.productoId!) && l.cantidadMerma == null && l.aplicarMermaSugerida
        ? true : undefined,
    }));
    return {
      bodegaId: v.bodegaId!,
      tipoRecepcion: v.tipoRecepcion,
      referenciaOrigenId: this.isOrderType() ? v.ordenId ?? undefined
        : this.isReturnType() ? v.ventaId ?? undefined : undefined,
      proveedorId: v.proveedorId ?? undefined,
      comentarios: v.comentarios.trim() || undefined,
      lineas,
      ...respaldoRequest(this.respaldo),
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
    this.isReturnType.set(false);
    this.respaldo.reset();
    this.saleLines = false;
    this.clearLines();
    this.addLine();
    this.warehouseId.set(null);
    this.noLocations.set(false);
    this.submitError.set(null);
    this.optionsError.set(null);
    this.idempotencyKey = crypto.randomUUID();
    this.lastBody = '';
    if (!this.catalogoAvailable) return;
    if (fixedOrderId != null) this.loadOrder(fixedOrderId);
    this.loadOptions();
    const pending = this.returnToReceive();
    if (pending) this.applyReturn(pending);
  }

  // Lo que se espera ya está decidido en Ventas: productos y cantidades no se editan.
  private applyReturn(pending: DevolucionPorRecibir): void {
    this.form.controls.tipoRecepcion.setValue('DEVOLUCION');
    this.form.controls.tipoRecepcion.disable({ emitEvent: false });
    this.form.controls.ventaId.setValue(pending.ventaId);
    this.form.controls.bodegaId.setValue(pending.bodegaId);
    this.clearLines();
    for (const line of pending.lineas) {
      this.addLine();
      const group = this.lines.at(this.lines.length - 1);
      group.controls.unidadId.setValue(line.unidadId);
      group.controls.unidadId.disable({ emitEvent: false });
      group.controls.productoId.setValue(line.productoId);
      group.controls.productoId.disable({ emitEvent: false });
      group.controls.cantidad.setValue(line.cantidad);
      group.controls.cantidad.addValidators(Validators.max(line.cantidad));
    }
  }

  retryOptions(): void {
    this.optionsError.set(null);
    this.loadOptions();
    this.loadLocations(this.form.controls.bodegaId.value);
  }

  private loadOptions(): void {
    this.loadingOptions.set(true);
    forkJoin({ bodegas: this.scopeOptions.warehouses(null), unidades: this.unidadService.listar() })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: ({ bodegas, unidades }) => {
          const labels = new Map(warehouseOptions(bodegas).map(o => [o.id, o.label]));
          this.bodegas.set(bodegas.map(b => ({ ...b, label: labels.get(b.id)! })));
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
    const wasReturn = this.isReturnType();
    this.isReturnType.set(type === 'DEVOLUCION');
    this.form.controls.ventaId.setValue(null);
    if (type === 'DEVOLUCION') this.form.controls.proveedorId.setValue(null);
    else if (wasReturn) this.resetSaleLines();
    this.orderError.set(null);
    if (isOrder) { this.loadOrders(); return; }
    this.releaseOrder();
  }

  onSaleChosen({ sale, issued }: ReturnedSale): void {
    this.form.controls.ventaId.setValue(sale?.id ?? null);
    if (!issued?.lineas.length) {
      this.resetSaleLines();
      return;
    }
    if (sale && this.form.controls.bodegaId.value === null) this.form.controls.bodegaId.setValue(sale.bodegaId);
    this.clearLines();
    for (const line of issued.lineas) {
      this.addLine();
      const group = this.lines.at(this.lines.length - 1);
      group.controls.unidadId.setValue(line.unidadId);
      group.controls.productoId.setValue(line.productoId);
      group.controls.cantidad.setValue(line.cantidad);
      group.controls.cantidad.addValidators(Validators.max(line.cantidad));
      const [only, ...others] = line.contenedores;
      if (only && !others.length && only.numeroLote) {
        group.patchValue({
          numeroLote: only.numeroLote,
          fechaVencimiento: only.fechaVencimiento ? toLocalDate(only.fechaVencimiento) : null,
        });
      }
    }
    this.saleLines = true;
  }

  private resetSaleLines(): void {
    if (!this.saleLines) return;
    this.saleLines = false;
    this.clearLines();
    this.addLine();
  }

  onScanned(code: string): void {
    // A read typed into a label field is that line's code, not a product.
    const match = /^rec-code-(\d+)$/.exec(document.activeElement?.id ?? '');
    if (match) this.lines.at(Number(match[1]))?.controls.codigoBarras.setValue(code);
    else this.scanHandler.handle(code);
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
    return `${o.numero} · ${UI.ORDER_STATES[o.estado] ?? o.estado}`;
  }

  private loadOrder(id: number): void {
    this.loadingOrder.set(true);
    this.orderError.set(null);
    this.ordenService.obtener(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => {
        this.loadingOrder.set(false);
        if (receivableByProduct(order).length === 0) {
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
    this.loadQuarantine(order.id);
    if (!this.orders().some(o => o.id === order.id)) {
      this.orders.update(list => [...list, { id: order.id, label: order.numero }]);
    }
    this.form.controls.ordenId.setValue(order.id, { emitEvent: false });
    this.form.controls.proveedorId.setValue(order.proveedorId);
    this.form.controls.proveedorId.disable({ emitEvent: false });
    // The destination of the order is only a suggestion: a warehouse chosen by the user stays.
    const warehouse = this.form.controls.bodegaId;
    if (warehouse.pristine) warehouse.setValue(order.bodegaDestinoId ?? null);
    this.clearLines();
    for (const line of receivableByProduct(order)) {
      this.addLine();
      const group = this.lines.at(this.lines.length - 1);
      // Orders are received in the base unit, whatever unit they were captured in.
      if (line.unidadBaseId != null) {
        group.controls.unidadId.setValue(line.unidadBaseId);
        group.controls.unidadId.disable({ emitEvent: false });
      }
      group.controls.productoId.setValue(line.productoId);
      group.controls.productoId.disable({ emitEvent: false });
      const balance = line.saldoBase ?? line.saldo;
      group.controls.cantidad.setValue(balance);
      group.controls.cantidad.addValidators(Validators.max(balance));
    }
  }

  private releaseOrder(): void {
    if (!this.order() && this.form.controls.ordenId.value == null) return;
    this.order.set(null);
    this.quarantine.set(new Set());
    this.form.controls.ordenId.setValue(null, { emitEvent: false });
    this.form.controls.proveedorId.enable({ emitEvent: false });
    this.form.controls.proveedorId.setValue(null);
    this.clearLines();
    this.addLine();
  }

  inQuarantine(line: LineGroup): boolean {
    return this.quarantine().has(line.controls.productoId.getRawValue()!);
  }

  /** What the policy sends to inspection enters quarantine; without this answer the server still enforces it. */
  private loadQuarantine(orderId: number): void {
    this.quarantine.set(new Set());
    this.inspectionService.productosAInspeccionar(orderId).pipe(
      catchError(() => of([] as number[])), takeUntilDestroyed(this.destroyRef),
    ).subscribe(products => {
      if (this.order()?.id !== orderId) return;
      this.quarantine.set(new Set(products));
      for (const line of this.lines.controls.filter(l => this.inQuarantine(l))) {
        line.controls.ubicacionId.removeValidators(Validators.required);
        line.controls.ubicacionId.setValue(null);
        line.controls.cantidadMerma.setValue(null);
      }
    });
  }

  unitName(line: LineGroup): string | null {
    return this.unidades().find(u => u.id === line.controls.unidadId.value)?.nombre ?? null;
  }

  private loadLocations(bodegaId: number | null): void {
    this.lines.controls.forEach(l => l.controls.ubicacionId.setValue(null));
    this.noLocations.set(false);
    this.warehouseId.set(bodegaId);
    this.locationProbe.next(bodegaId);
  }
}
