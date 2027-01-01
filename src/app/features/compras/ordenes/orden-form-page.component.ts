import { CurrencyPipe, formatCurrency } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl, FormArray, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { CheckboxModule } from 'primeng/checkbox';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { TooltipModule } from 'primeng/tooltip';
import { Subject, catchError, debounceTime, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';
import { COMPRAS_UI, LINEA_UI, PRECIO_UI, SCAN_UI } from '@core/constants';
import {
  BodegaResponse, CalculoOrden, CompararPreciosRequest, DesviacionPrecio, OrdenCompra, OrdenCompraRequest, ProductoResponse, ScanFeedback, OpcionUnidad, Sucursal, TipoLineaOrden, UnidadSeleccion,
} from '@core/models';
import {
  CotizacionService, OrdenCompraService, ProductScanScopeFactory, ScanHandlerService, ScanScopeService, ScopeOptionsService, SessionService,
} from '@core/services';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ScanScopeBarComponent } from '@shared/components/scan-scope-bar/scan-scope-bar.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { UnidadPickerComponent } from '@shared/components/unidad-picker/unidad-picker.component';
import { optionBody } from '@core/utils/unidad-opcion';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { CargoForm, OrdenCargosComponent, newCharge, toCharge } from './orden-cargos.component';
import { OrdenRepartoComponent } from './orden-reparto.component';
import { focusFieldAfterRender } from '@shared/utils/focus-field';
import { UiError, fromIsoDate, isInactiveBranch, isInactiveWarehouse, roundQuantity, serverDetail, toIsoDate, withHint } from './orden-utils';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { OUT_OF_SCOPE_CODE, forbiddenText, readApiError } from '@core/utils/api-error';
import { proposedBranch } from '@core/utils/scope-options';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { warehouseOptions as toWarehouseOptions } from '@core/utils/warehouse-branch';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { businessNow, dayStart } from '@core/utils/business-date';
import { notBlank } from '@shared/forms/form-validators';
import { DayStartPipe } from '@shared/pipes/day-start.pipe';
import { OrdenLineaCatalogos } from './orden-linea-catalogos';
import { PrecioSugeridoComponent } from '../proveedores/precio-sugerido.component';
import { OrdenLineaExtrasComponent } from './orden-linea-extras.component';

type LineForm = FormGroup<{
  id: FormControl<number | null>;
  tipoLinea: FormControl<TipoLineaOrden>;
  descripcion: FormControl<string>;
  unidad: FormControl<string>;
  gravado: FormControl<boolean>;
  cuentaContable: FormControl<string | null>;
  categoriaActivo: FormControl<string | null>;
  centroCostoId: FormControl<number | null>;
  productoId: FormControl<number | null>;
  unidadId: FormControl<number | null>;
  presentacionId: FormControl<number | null>;
  cantidad: FormControl<number | null>;
  precioUnitario: FormControl<number | null>;
  descuento: FormControl<number | null>;
  peso: FormControl<number | null>;
}>;

type OrderForm = FormGroup<{
  proveedorId: FormControl<number | null>;
  sucursalId: FormControl<number | null>;
  bodegaDestinoId: FormControl<number | null>;
  fechaEmision: FormControl<Date | null>;
  fechaEntregaEsperada: FormControl<Date | null>;
  observaciones: FormControl<string>;
  lineas: FormArray<LineForm>;
  preciosIncluyenIva: FormControl<boolean>;
  ivaEsCosto: FormControl<boolean>;
  cargos: FormArray<CargoForm>;
}>;

const LINE_TYPES = (['BIEN', 'SERVICIO', 'GASTO', 'ACTIVO_FIJO'] as const)
  .map(value => ({ value, label: LINEA_UI.TYPES[value] }));

const takesProduct = (tipo: TipoLineaOrden): boolean => tipo === 'BIEN' || tipo === 'ACTIVO_FIJO';

// What each type demands, mirrored from the server so the error shows before saving.
const syncRules = (line: LineForm): void => {
  const { tipoLinea, productoId } = line.getRawValue();
  const noProduct = tipoLinea !== 'BIEN' && productoId === null;
  const expense = tipoLinea === 'SERVICIO' || tipoLinea === 'GASTO';
  const c = line.controls;
  const filled = [Validators.required, notBlank];
  const rules: [AbstractControl, boolean, ValidatorFn | ValidatorFn[]][] = [
    [c.productoId, tipoLinea === 'BIEN', Validators.required],
    [c.descripcion, noProduct, filled],
    [c.unidad, noProduct, filled],
    [c.cuentaContable, expense, Validators.required],
    [c.categoriaActivo, tipoLinea === 'ACTIVO_FIJO', Validators.required],
  ];
  for (const [control, required, validator] of rules) {
    control.setValidators(required ? validator : null);
    control.updateValueAndValidity({ emitEvent: false });
  }
};

const newLine = (): LineForm => new FormGroup({
  id: new FormControl<number | null>(null),
  tipoLinea: new FormControl<TipoLineaOrden>('BIEN', { nonNullable: true }),
  descripcion: new FormControl('', { nonNullable: true }),
  unidad: new FormControl('', { nonNullable: true }),
  gravado: new FormControl(true, { nonNullable: true }),
  cuentaContable: new FormControl<string | null>(null),
  categoriaActivo: new FormControl<string | null>(null),
  centroCostoId: new FormControl<number | null>(null),
  productoId: new FormControl<number | null>(null, Validators.required),
  unidadId: new FormControl<number | null>(null),
  presentacionId: new FormControl<number | null>(null),
  cantidad: new FormControl<number | null>(null, [Validators.required, Validators.min(0.0001)]),
  precioUnitario: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
  descuento: new FormControl<number | null>(null, Validators.min(0)),
  peso: new FormControl<number | null>(null, Validators.min(0.000001)),
});

const datesInOrder = (group: AbstractControl): ValidationErrors | null => {
  const issue = group.get('fechaEmision')?.value as Date | null;
  const expected = group.get('fechaEntregaEsperada')?.value as Date | null;
  return issue && expected && expected < dayStart(issue) ? { dateOrder: true } : null;
};

@Component({
  selector: 'app-orden-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DayStartPipe, ProductoLabelComponent, FormFieldComponent, FormSectionComponent, 
    ReactiveFormsModule, ButtonModule, DatePickerModule, FechaInicialDirective, InputNumberModule, InputTextModule, MessageModule, ProgressSpinnerModule,
    SelectModule, TextareaModule, TooltipModule, CurrencyPipe, ProductoPickerComponent, TerceroPickerComponent,
    ScanScopeBarComponent, ScanInputDirective, UnidadPickerComponent, CheckboxModule, OrdenCargosComponent,
    OrdenRepartoComponent, OrdenLineaExtrasComponent, PrecioSugeridoComponent,
  ],
  providers: [OrdenLineaCatalogos],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ editing() ? ui.EDIT_TITLE : ui.NEW_TITLE }}@if (order()) { <span class="muted"> · {{ order()!.numero }}</span> }</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button [label]="common.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" (onClick)="back()" />
    </div>

    @if (loading()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    } @else if (loadError()) {
      <div role="alert" class="stack">
        <p-message severity="error" [text]="loadError()!" />
        <div><p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="loadOrder()" /></div>
      </div>
    } @else {
      <form [formGroup]="form" (ngSubmit)="save()" class="form" novalidate scanInput scanEditableOnly
        (scanned)="scanHandler.handle($event)">
        @if (saveError()) { <p-message class="form-alert" severity="error" [text]="saveError()!" role="alert" /> }

        <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTION_HEADER">
          <div class="form-grid form-grid--3">
            <app-form-field [label]="ui.SUPPLIER" for="oc-proveedor" [control]="form.controls.proveedorId">
              <app-tercero-picker formControlName="proveedorId" partyRole="PROVEEDOR" inputId="oc-proveedor" />
            </app-form-field>
            @if (branchesFailed()) {
              <div class="form-field" role="alert">
                <span class="label">{{ common.BRANCH }}</span>
                <small class="field-error">{{ common.BRANCHES_ERROR }} {{ ui.BRANCHES_HINT }}</small>
                <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" size="small" (onClick)="loadBranches()" />
              </div>
            } @else if (showBranch()) {
              <app-form-field [label]="common.BRANCH" for="oc-sucursal" [control]="form.controls.sucursalId" [error]="errors.of('sucursalId')">
                <p-select inputId="oc-sucursal" formControlName="sucursalId" [options]="branchOptions()" optionLabel="label" optionValue="id"
                  [filter]="branchOptions().length > 8" filterBy="label" appendTo="body" />
              </app-form-field>
            }
            <app-form-field [label]="ui.WAREHOUSE" for="oc-bodega" [error]="errors.of('bodegaDestinoId')"
              [hint]="warehouseHint()">
              @if (warehousesFailed()) {
                <small class="field-error" role="alert">{{ ui.WAREHOUSES_ERROR }}</small>
                <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" size="small" (onClick)="refreshWarehouses()" />
              } @else {
                <p-select inputId="oc-bodega" [options]="warehouseOptions()" [filter]="true" filterBy="label" formControlName="bodegaDestinoId" optionLabel="label" optionValue="id"
                  [placeholder]="ui.WAREHOUSE_PLACEHOLDER" [emptyMessage]="ui.WAREHOUSE_EMPTY" [showClear]="true" appendTo="body" [loading]="warehousesLoading()" />
              }
            </app-form-field>
            <app-form-field [label]="ui.ISSUE_DATE" for="oc-emision" [control]="form.controls.fechaEmision">
              <p-datepicker appFechaInicial inputId="oc-emision" formControlName="fechaEmision" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" />
            </app-form-field>
            <app-form-field [label]="ui.EXPECTED_DATE" for="oc-entrega" [error]="submitted() && form.hasError('dateOrder') ? ui.DATE_ORDER : null">
              <p-datepicker appFechaInicial inputId="oc-entrega" formControlName="fechaEntregaEsperada" dateFormat="dd/mm/yy" [showIcon]="true" [showClear]="true"
                appendTo="body" [minDate]="form.controls.fechaEmision.value | dayStart" />
            </app-form-field>
            <app-form-field class="span-full" [label]="ui.NOTES" for="oc-notas" [control]="form.controls.observaciones">
              <textarea id="oc-notas" pTextarea formControlName="observaciones" rows="2" maxlength="500"></textarea>
            </app-form-field>
          </div>
        </app-form-section>

        <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTION_LINES">
          <p-button sectionActions type="button" [label]="ui.ADD_LINE" icon="pi pi-plus" severity="secondary" [outlined]="true" size="small" (onClick)="addLine()" />

          <app-scan-scope-bar [message]="scanUi.PURCHASE_ORDER" />

          @if (lines.length === 0) {
            <p class="field-error" role="alert">{{ ui.LINES_REQUIRED }}</p>
          }

          <div formArrayName="lineas" class="lines">
            @for (view of lineViews(); track view.line; let i = $index) {
              @let line = view.line;
              <div class="line" [formGroupName]="i">
                <app-form-field class="type" [label]="lineUi.TYPE" [for]="'oc-tipo-' + i">
                  <p-select [inputId]="'oc-tipo-' + i" formControlName="tipoLinea" [options]="lineTypes" optionLabel="label"
                    optionValue="value" appendTo="body" />
                </app-form-field>
                @if (view.takesProduct) {
                  <app-form-field [error]="errors.of('lineas.' + i + '.productoId')" class="product"
                    [label]="view.tipo === 'ACTIVO_FIJO' ? lineUi.PRODUCT_OPTIONAL : ui.PRODUCT" [for]="'oc-prod-' + i"
                    [control]="line.controls.productoId" [messages]="{ required: lineUi.REQUIRED.PRODUCT }">
                    <app-producto-picker formControlName="productoId" [inputId]="'oc-prod-' + i" />
                  </app-form-field>
                } @else {
                  <app-form-field [error]="errors.of('lineas.' + i + '.descripcion') ?? errors.of('lineas.' + i + '.productoId')"
                    class="product" [label]="lineUi.DESCRIPTION" [for]="'oc-desc-text-' + i" [control]="line.controls.descripcion"
                    [messages]="{ required: lineUi.REQUIRED.DESCRIPTION }">
                    <input pInputText [id]="'oc-desc-text-' + i" formControlName="descripcion" maxlength="250" />
                  </app-form-field>
                }
                @if (view.productId !== null) {
                  <div class="form-field">
                    <label [for]="'oc-uni-' + i">{{ ui.UNIT }}</label>
                    <app-unidad-picker [inputId]="'oc-uni-' + i" [productoId]="view.productId" uso="compra"
                      [cantidad]="line.controls.cantidad.value" [initial]="view.initial" (selectionChange)="onUnit(line, $event)" />
                  </div>
                } @else if (view.tipo === 'BIEN') {
                  <div class="form-field">
                    <label [for]="'oc-uni-' + i">{{ ui.UNIT }}</label>
                    <input pInputText class="unit" [id]="'oc-uni-' + i" [value]="ui.UNIT_PENDING" readonly />
                  </div>
                } @else {
                  <app-form-field [error]="errors.of('lineas.' + i + '.unidad')" [label]="lineUi.UNIT_TEXT" [for]="'oc-uni-' + i"
                    [control]="line.controls.unidad" [messages]="{ required: lineUi.REQUIRED.UNIT }">
                    <input pInputText class="unit" [id]="'oc-uni-' + i" formControlName="unidad" maxlength="100"
                      [placeholder]="lineUi.UNIT_TEXT_PLACEHOLDER" />
                  </app-form-field>
                }
                <app-form-field [error]="errors.of('lineas.' + i + '.cantidad')" [label]="ui.QUANTITY" [for]="'oc-cant-' + i" [control]="line.controls.cantidad" [messages]="{ required: ui.QUANTITY_POSITIVE, min: ui.QUANTITY_POSITIVE }">
                  <p-inputNumber [inputId]="'oc-cant-' + i" formControlName="cantidad" [min]="0" [maxFractionDigits]="4" [useGrouping]="false" />
                </app-form-field>
                <app-form-field [error]="errors.of('lineas.' + i + '.precioUnitario')" [label]="view.priceLabel" [for]="'oc-precio-' + i" [control]="line.controls.precioUnitario" [messages]="{ required: ui.PRICE_NON_NEGATIVE, min: ui.PRICE_NON_NEGATIVE }">
                  <p-inputNumber [inputId]="'oc-precio-' + i" formControlName="precioUnitario" [min]="0"
                    mode="currency" currency="USD" locale="en-US" [maxFractionDigits]="6" [minFractionDigits]="2" />
                  @if (view.productId !== null) {
                    <app-precio-sugerido [supplierId]="form.controls.proveedorId.value" [productId]="view.productId"
                      [unitId]="line.controls.unidadId.value" [presentationId]="line.controls.presentacionId.value"
                      [quantity]="line.controls.cantidad.value" [date]="issueDate()" [current]="line.controls.precioUnitario.value"
                      (use)="line.controls.precioUnitario.setValue($event)" />
                  }
                </app-form-field>
                <div class="form-field subtotal">
                  <span class="label">{{ ui.SUBTOTAL }}</span>
                  <strong>{{ view.subtotal | currency: 'USD' : 'symbol' : '1.2-2' }}</strong>
                </div>
                <app-form-field [error]="errors.of('lineas.' + i + '.descuento')" class="discount" [label]="charges.LINE_DISCOUNT" [for]="'oc-desc-' + i" [control]="line.controls.descuento">
                  <p-inputNumber [inputId]="'oc-desc-' + i" formControlName="descuento" [min]="0" mode="currency" currency="USD" locale="en-US" />
                </app-form-field>
                @if (needsWeight()) {
                  <app-form-field [error]="errors.of('lineas.' + i + '.peso')" class="weight" [label]="charges.LINE_WEIGHT" [for]="'oc-peso-' + i" [control]="line.controls.peso"
                    [error]="submitted() && line.controls.peso.value === null ? charges.WEIGHT_NEEDED : null">
                    <p-inputNumber [inputId]="'oc-peso-' + i" formControlName="peso" [min]="0" [maxFractionDigits]="6" [useGrouping]="false" />
                  </app-form-field>
                }
                @if (view.tipo !== 'BIEN') {
                  <app-orden-linea-extras [line]="line" [controls]="line.controls" [index]="i" [tipo]="view.tipo" [productId]="view.productId"
                    [account]="view.account" [errors]="errors" />
                }
                <p-button class="remove" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true"
                  [pTooltip]="ui.REMOVE_LINE" [ariaLabel]="ui.REMOVE_LINE + ' ' + (i + 1)" (onClick)="removeLine(i)" />
              </div>
            }
          </div>

          @for (warning of priceWarnings(); track warning.id) {
            <p-message severity="warn" role="status">
              <app-producto-label [id]="warning.id" />: {{ warning.text }}
            </p-message>
          }

          <div class="total-row">
            <span>{{ ui.TOTAL }}</span>
            <strong>{{ total() | currency: 'USD' : 'symbol' : '1.2-2' }}</strong>
          </div>
        </app-form-section>

        <app-form-section [panel]="true" [level]="2" [heading]="charges.SECTION">
          <p-button sectionActions type="button" [label]="charges.ADD" icon="pi pi-plus" severity="secondary" [outlined]="true"
            size="small" (onClick)="addCharge()" />
          <div class="tax-flags">
            <label><p-checkbox formControlName="preciosIncluyenIva" [binary]="true" /> {{ charges.PRICES_WITH_VAT }}</label>
            <label><p-checkbox formControlName="ivaEsCosto" [binary]="true" /> {{ charges.VAT_IS_COST }}</label>
          </div>
          <app-orden-cargos [charges]="chargeForms" />
          @if (needsPreview()) {
            <section aria-live="polite" aria-labelledby="oc-preview">
              <h3 id="oc-preview">{{ charges.PREVIEW }}</h3>
              @if (previewError()) {
                <p-message severity="warn" [text]="previewError()!" />
              } @else if (preview(); as calculo) {
                <app-orden-reparto [calculo]="calculo" />
              } @else {
                <p class="muted">{{ charges.PREVIEW_WAIT }}</p>
              }
            </section>
          }
        </app-form-section>

        @if (submitted() && form.invalid) { <p-message severity="warn" [text]="ui.INVALID_SUMMARY" role="alert" /> }

        <div class="form-actions form-actions--sticky">
          <p-button [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="back()" />
          <p-button type="submit" icon="pi pi-check" [label]="editing() ? common.SAVE : common.CREATE" [loading]="saving()" />
        </div>
      </form>
    }
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1.5rem; }
    .muted { color: var(--p-text-muted-color); font-weight: 400; }
    .lines { display: flex; flex-direction: column; gap: 0.75rem; container-type: inline-size; }
    .line {
      display: grid; gap: 0.75rem; align-items: start; padding: 0.75rem;
      border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius);
      grid-template-columns: 1fr;
    }
    .subtotal { justify-content: center; }
    .unit { width: 100%; background: var(--p-content-hover-background); }
    .tax-flags { display: flex; flex-wrap: wrap; gap: 1rem; margin-bottom: 0.75rem; }
    .tax-flags label { display: inline-flex; align-items: center; gap: 0.4rem; }
    h3 { font-size: 1rem; margin: 1rem 0 0.5rem; }
    .total-row {
      display: flex; justify-content: flex-end; gap: 1rem; align-items: baseline; margin-top: 1rem; font-size: 1.1rem;
    }
    @container (min-width: 60rem) {
      .line { grid-template-columns: minmax(12rem, 2.4fr) minmax(10rem, 1.6fr) minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, .9fr) auto; }
      .subtotal { padding-top: 1.7rem; }
      .line > p-button { margin-top: 1.5rem; grid-column: 6; grid-row: 2; }
      .type { grid-column: 1; grid-row: 1; }
      .discount { grid-column: 4; }
      .weight { grid-column: 3; }
    }
  `,
})
export class OrdenFormPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ordenes = inject(OrdenCompraService);
  private readonly scopeOptions = inject(ScopeOptionsService);
  private readonly prices = inject(CotizacionService);
  private readonly session = inject(SessionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly scanScopes = inject(ScanScopeService);
  private readonly scanFactory = inject(ProductScanScopeFactory);
  readonly scanHandler = inject(ScanHandlerService);

  readonly scanUi = SCAN_UI.SCOPE;
  readonly ui = COMPRAS_UI.FORM;
  readonly common = COMPRAS_UI.COMMON;
  readonly charges = COMPRAS_UI.CHARGES;
  readonly lineUi = LINEA_UI;
  readonly lineTypes = LINE_TYPES;

  readonly orderId = Number(this.route.snapshot.paramMap.get('id')) || null;
  readonly editing = signal(this.orderId !== null);
  readonly order = signal<OrdenCompra | null>(null);
  readonly loading = signal(this.orderId !== null);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly submitted = signal(false);
  readonly warehouses = signal<BodegaResponse[]>([]);
  readonly warehousesLoading = signal(true);
  readonly warehousesFailed = signal(false);
  readonly warehouseOptions = computed(() => {
    const options = toWarehouseOptions(this.warehouses());
    // The destination of the order may be inactive by now: it is still shown by name.
    const current = this.order()?.bodegaDestino;
    if (current?.nombre && current.id === this.value().bodegaDestinoId && !options.some(o => o.id === current.id)) {
      options.push({ id: current.id, label: `${current.codigo} · ${current.nombre}` });
    }
    return options;
  });
  private readonly branches = signal<Sucursal[]>([]);
  private readonly branchesLoading = signal(true);
  readonly branchesFailed = signal(false);
  readonly branchOptions = computed(() => {
    const current = this.order()?.sucursal;
    return this.branches().filter(b => b.activa || b.id === current?.id).map(b => ({
      id: b.id,
      label: b.activa ? b.nombre ?? b.codigo : this.common.INACTIVE_BRANCH(b.nombre ?? b.codigo),
    }));
  });
  /** No active branch and no reach over the head office: the order needs a branch chosen by hand. */
  readonly mustChooseBranch = signal(false);
  readonly showBranch = computed(() => this.branchOptions().length > 1 || this.mustChooseBranch());
  private readonly warehouseQuery = new Subject<number | null | undefined>();

  readonly form: OrderForm = new FormGroup({
    proveedorId: new FormControl<number | null>(null, Validators.required),
    sucursalId: new FormControl<number | null>(null),
    bodegaDestinoId: new FormControl<number | null>(null),
    fechaEmision: new FormControl<Date | null>(businessNow(), Validators.required),
    fechaEntregaEsperada: new FormControl<Date | null>(null),
    observaciones: new FormControl('', { nonNullable: true, validators: Validators.maxLength(500) }),
    lineas: new FormArray<LineForm>([], { validators: Validators.required }),
    preciosIncluyenIva: new FormControl(false, { nonNullable: true }),
    ivaEsCosto: new FormControl(false, { nonNullable: true }),
    cargos: new FormArray<CargoForm>([]),
  }, { validators: [datesInOrder] });

  get lines(): FormArray<LineForm> { return this.form.controls.lineas; }
  get chargeForms(): FormArray<CargoForm> { return this.form.controls.cargos; }

  private readonly value = toSignal(
    this.form.valueChanges.pipe(startWith(null), map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );
  readonly subtotals = computed(() =>
    this.value().lineas.map(l => roundQuantity((l.cantidad ?? 0) * (l.precioUnitario ?? 0))));
  readonly total = computed(() => (this.needsPreview() ? this.preview()?.total : null)
    ?? roundQuantity(this.subtotals().reduce((sum, s) => sum + s, 0)));
  readonly needsWeight = computed(() => this.value().cargos.some(c => c.base === 'PESO'));
  readonly needsPreview = computed(() => {
    const v = this.value();
    return v.cargos.length > 0 || v.preciosIncluyenIva || v.ivaEsCosto || v.lineas.some(l => !!l.descuento);
  });
  readonly preview = signal<CalculoOrden | null>(null);
  readonly previewError = signal<string | null>(null);
  private readonly previewRequest = computed(() => {
    const v = this.value();
    const complete = this.needsPreview() && v.proveedorId != null && v.fechaEmision != null && v.lineas.length > 0
      && v.lineas.every(l => !!l.cantidad && l.precioUnitario != null)
      && v.cargos.every(c => !!c.monto) && this.form.controls.lineas.valid;
    return complete ? JSON.stringify(this.toRequest()) : null;
  });
  readonly lineViews = computed(() => {
    const values = this.value().lineas;
    const subtotals = this.subtotals();
    const selections = this.selections();
    return this.lines.controls.map((line, i) => {
      const name = selections.get(line)?.nombre;
      return {
        line,
        tipo: values[i]?.tipoLinea ?? 'BIEN',
        takesProduct: takesProduct(values[i]?.tipoLinea ?? 'BIEN'),
        productId: values[i]?.productoId ?? null,
        account: values[i]?.cuentaContable ?? null,
        subtotal: subtotals[i],
        initial: this.initialOptions.get(line) ?? null,
        priceLabel: name ? this.ui.UNIT_PRICE_PER(name) : this.ui.UNIT_PRICE,
      };
    });
  });

  private readonly deviations = signal<DesviacionPrecio[]>([]);
  readonly priceWarnings = computed(() => this.deviations().filter(d => d.excede).map(d => ({
    id: d.productoId,
    text: PRECIO_UI.WARNING(d.desviacion, formatCurrency(d.ultimoBase, 'en-US', '$', 'USD', '1.2-6'),
      d.fecha.split('-').reverse().join('/'), d.documentoNumero),
  })));
  private readonly comparison = computed(() => {
    const v = this.value();
    const lineas = v.lineas.filter(l => l.productoId != null && l.precioUnitario != null)
      .map(l => ({ productoId: l.productoId!, ...optionBody(l), precioUnitario: l.precioUnitario! }));
    return v.proveedorId != null && lineas.length
      ? JSON.stringify({ proveedorId: v.proveedorId, preciosIncluyenIva: v.preciosIncluyenIva, lineas }) : null;
  });

  private readonly selections = signal<ReadonlyMap<LineForm, UnidadSeleccion | null>>(new Map());
  private readonly initialOptions = new WeakMap<LineForm, OpcionUnidad>();

  readonly errors = serverFieldErrors([this.form]);

  readonly warehouseHint = computed(() => {
    if (this.mustChooseBranch() && this.value().sucursalId === null) return this.ui.WAREHOUSE_PICK_BRANCH;
    return this.showBranch() ? this.ui.WAREHOUSE_HINT_BRANCH : this.ui.WAREHOUSE_HINT;
  });

  // New key per unique body: the same key is only reused when retrying an identical submission.
  private idempotencyKey = crypto.randomUUID();
  private lastSubmitted = '';

  constructor() {
    this.scanScopes.bind(this.scanFactory.create(product => this.addScanned(product)), () => !this.loading() && !this.loadError());
    this.warehouseQuery.pipe(
      // null: the branch is still to be chosen, so there is nothing to offer.
      switchMap(branchId => branchId === null ? of<BodegaResponse[]>([])
        : this.scopeOptions.warehouses(branchId).pipe(catchError(() => of(null)))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(list => {
      this.warehouses.set(list ?? []);
      this.warehousesFailed.set(list === null);
      this.warehousesLoading.set(false);
    });
    this.form.controls.sucursalId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.form.controls.bodegaDestinoId.setValue(null);
      this.refreshWarehouses();
    });
    toObservable(this.previewRequest).pipe(
      debounceTime(400),
      distinctUntilChanged(),
      switchMap(body => body === null ? of(null) : this.ordenes.calcular(JSON.parse(body) as OrdenCompraRequest).pipe(
        catchError((err: UiError) => of({ error: serverDetail(err) || this.charges.PREVIEW_ERROR })))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(result => {
      this.previewError.set(result && 'error' in result ? result.error : null);
      this.preview.set(result && 'error' in result ? null : result);
    });
    if (this.session.can('compras.precio.consultar')) {
      toObservable(this.comparison).pipe(
        debounceTime(400),
        distinctUntilChanged(),
        switchMap(body => body === null ? of<DesviacionPrecio[]>([])
          : this.prices.comparar(JSON.parse(body) as CompararPreciosRequest).pipe(catchError(() => of<DesviacionPrecio[]>([])))),
        takeUntilDestroyed(this.destroyRef),
      ).subscribe(list => this.deviations.set(list));
    }
    this.loadBranches();
    this.addLine();
    if (this.orderId !== null) { this.loadOrder(); }
  }

  addLine(): void { this.lines.push(this.watched(newLine())); }
  addCharge(): void { this.chargeForms.push(newCharge()); }

  issueDate(): string | null {
    const date = this.form.controls.fechaEmision.value;
    return date ? toIsoDate(date) : null;
  }

  onUnit(line: LineForm, selection: UnidadSeleccion | null): void {
    this.selections.update(current => new Map(current).set(line, selection));
    if (!selection) return;
    line.controls.unidadId.setValue(selection.unidadId ?? null);
    line.controls.presentacionId.setValue(selection.presentacionId ?? null);
  }

  private useOption(line: LineForm, option: OpcionUnidad | null): void {
    if (option) { this.initialOptions.set(line, option); } else { this.initialOptions.delete(line); }
    line.controls.unidadId.setValue(option?.unidadId ?? null);
    line.controls.presentacionId.setValue(option?.presentacionId ?? null);
    this.selections.update(current => new Map(current).set(line, null));
  }

  private watched(line: LineForm): LineForm {
    line.controls.productoId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.useOption(line, null);
      syncRules(line);
    });
    line.controls.tipoLinea.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(tipo => this.retype(line, tipo));
    syncRules(line);
    return line;
  }

  // Drops what the new type cannot carry, so nothing hidden travels with the line.
  private retype(line: LineForm, tipo: TipoLineaOrden): void {
    const c = line.controls;
    if (!takesProduct(tipo)) c.productoId.setValue(null);
    if (tipo !== 'ACTIVO_FIJO') c.categoriaActivo.setValue(null);
    if (tipo === 'BIEN') {
      c.descripcion.setValue('');
      c.cuentaContable.setValue(null);
      c.centroCostoId.setValue(null);
    }
    syncRules(line);
  }

  private unitsNotReady(): boolean {
    return this.lines.controls.some(line => {
      const selection = this.selections().get(line);
      return line.controls.productoId.value !== null && (!selection || !!selection.error);
    });
  }
  private addScanned(product: ProductoResponse): ScanFeedback {
    const presentation = product.presentacion;
    if (presentation && !presentation.activo) {
      return { severity: 'warn', text: SCAN_UI.SCOPE.INACTIVE(`${product.sku} · ${presentation.nombre}`) };
    }
    const sameOption = (line: LineForm): boolean => {
      const { unidadId, presentacionId } = line.getRawValue();
      return presentation ? presentacionId === presentation.id
        : presentacionId === null && (unidadId === null || unidadId === product.unidadBaseId);
    };
    const ofProduct = this.lines.controls.filter(line => line.controls.productoId.value === product.id);
    const match = ofProduct.find(sameOption);
    const existing = match ? this.lines.controls.indexOf(match) : -1;
    if (!match && ofProduct.length) return { severity: 'warn', text: this.ui.OTHER_UNIT(product.sku) };
    if (existing >= 0) {
      const quantity = (this.lines.at(existing).controls.cantidad.value ?? 0) + 1;
      this.lines.at(existing).controls.cantidad.setValue(quantity);
      focusFieldAfterRender(this.injector, `oc-cant-${existing}`);
      return { severity: 'success', text: SCAN_UI.SCOPE.INCREASED(product.sku, quantity) };
    }
    let index = this.lines.controls.findIndex(line =>
      line.controls.productoId.value === null && line.controls.tipoLinea.value === 'BIEN');
    if (index < 0) { this.addLine(); index = this.lines.length - 1; }
    const line = this.lines.at(index);
    line.patchValue({ productoId: product.id, cantidad: 1 });
    if (presentation) { this.useOption(line, { presentacionId: presentation.id }); }
    focusFieldAfterRender(this.injector, `oc-cant-${index}`);
    return {
      severity: 'success',
      text: SCAN_UI.SCOPE.ADDED(presentation ? `${product.sku} · ${presentation.nombre}` : product.sku),
    };
  }

  removeLine(index: number): void { this.lines.removeAt(index); }
  back(): void {
    void this.router.navigate(this.orderId !== null ? ['/compras/ordenes', this.orderId] : ['/compras/ordenes']);
  }

  loadOrder(): void {
    if (this.orderId === null) { return; }
    this.loading.set(true);
    this.loadError.set(null);
    this.ordenes.obtener(this.orderId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => {
        if (order.estado !== 'BORRADOR') {
          this.loadError.set(this.ui.NOT_EDITABLE);
          this.loading.set(false);
          return;
        }
        this.order.set(order);
        this.fill(order);
        this.loading.set(false);
        this.refreshWarehouses();
      },
      error: (err: UiError) => {
        if (readApiError(err).codigo === OUT_OF_SCOPE_CODE) {
          void this.router.navigate(['/compras/ordenes'], { replaceUrl: true });
          return;
        }
        this.loadError.set(err.status === 404 ? COMPRAS_UI.DETAIL.NOT_FOUND : err.userMessage ?? this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  save(): void {
    this.submitted.set(true);
    this.saveError.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid) { focusFirstError(this.injector); return; }
    if (this.unitsNotReady()) { this.saveError.set(this.ui.UNIT_NOT_READY); return; }
    if (this.needsWeight() && this.lines.controls.some(l => l.controls.peso.value === null)) {
      this.saveError.set(this.charges.WEIGHT_NEEDED);
      return;
    }
    const request = this.toRequest();
    const current = this.order();
    this.saving.set(true);
    if (current) {
      this.ordenes.actualizar(current.id, current.version, request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: order => this.done(order),
        error: (err: UiError) => this.fail(err),
      });
      return;
    }
    const serialized = JSON.stringify(request);
    if (serialized !== this.lastSubmitted) {
      this.idempotencyKey = crypto.randomUUID();
      this.lastSubmitted = serialized;
    }
    this.ordenes.crear(request, this.idempotencyKey).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => this.done(order),
      error: (err: UiError) => this.fail(err),
    });
  }

  private done(order: OrdenCompra): void {
    this.saving.set(false);
    void this.router.navigate(['/compras/ordenes', order.id], {
      state: { notice: this.editing() ? this.ui.UPDATED : this.ui.CREATED },
    });
  }

  private fail(err: UiError): void {
    this.saving.set(false);
    const detail = serverDetail(err);
    const api = readApiError(err);
    if (api.codigo === 'COM-SUC-001') {
      this.errors.show({ apiError: { ...api, errores: [{ campo: 'bodegaDestinoId', mensaje: detail || api.mensaje }] } });
      focusFieldAfterRender(this.injector, 'oc-bodega');
    } else if (this.errors.show(err) && (err.status === 400 || err.status === 422)) {
      this.saveError.set(err.userMessage ?? this.ui.SAVE_ERROR);
    } else if (isInactiveWarehouse(err)) {
      this.saveError.set(withHint(detail, this.ui.INACTIVE_WAREHOUSE_HINT));
    } else if (isInactiveBranch(err)) {
      this.saveError.set(withHint(detail, this.ui.INACTIVE_BRANCH_HINT));
    } else if (err.status === 503) {
      this.saveError.set(withHint(detail, this.ui.UNAVAILABLE_HINT));
    } else if (err.status === 409) {
      this.saveError.set(`${this.ui.CONFLICT_HINT}${detail ? ` (${detail})` : ''}`);
    } else if (err.status === 422) {
      this.saveError.set(detail || this.ui.SAVE_ERROR);
    } else if (err.status === 403) {
      this.saveError.set(forbiddenText(err, this.common.FORBIDDEN_HINT));
    } else if (api.codigo === OUT_OF_SCOPE_CODE) {
      this.saveError.set(this.ui.OUT_OF_SCOPE);
    } else if (err.status === 404) {
      this.saveError.set(detail ? `${this.ui.CATALOG_HINT} (${detail})` : this.ui.CATALOG_HINT);
    } else {
      this.saveError.set(err.userMessage ?? this.ui.SAVE_ERROR);
    }
  }

  private toRequest(): OrdenCompraRequest {
    const v = this.form.getRawValue();
    return {
      proveedorId: v.proveedorId!,
      ...(v.sucursalId === null ? {} : { sucursalId: v.sucursalId }),
      bodegaDestinoId: v.bodegaDestinoId,
      fechaEmision: toIsoDate(v.fechaEmision!),
      fechaEntregaEsperada: v.fechaEntregaEsperada ? toIsoDate(v.fechaEntregaEsperada) : null,
      observaciones: v.observaciones.trim() || null,
      lineas: v.lineas.map(l => ({
        ...(l.id === null ? {} : { id: l.id }),
        tipoLinea: l.tipoLinea,
        ...(l.productoId === null
          ? { descripcion: l.descripcion.trim(), unidad: l.unidad.trim(), gravado: l.gravado }
          : { productoId: l.productoId, ...optionBody(l), ...(l.descripcion.trim() ? { descripcion: l.descripcion.trim() } : {}) }),
        cantidad: l.cantidad!, precioUnitario: l.precioUnitario!,
        ...(l.descuento ? { descuento: l.descuento } : {}),
        ...(l.peso ? { peso: l.peso } : {}),
        ...(l.categoriaActivo ? { categoriaActivo: l.categoriaActivo } : {}),
        ...(l.cuentaContable ? { cuentaContable: l.cuentaContable } : {}),
        ...(l.centroCostoId === null ? {} : { centroCostoId: l.centroCostoId }),
      })),
      preciosIncluyenIva: v.preciosIncluyenIva,
      ivaAcreditable: !v.ivaEsCosto,
      cargos: this.chargeForms.controls.map(toCharge),
    };
  }

  private fill(order: OrdenCompra): void {
    this.lines.clear();
    for (const line of order.lineas) {
      const group = this.watched(newLine());
      group.controls.tipoLinea.setValue(line.tipoLinea ?? 'BIEN');
      group.patchValue({
        id: line.id,
        descripcion: line.descripcion ?? '',
        unidad: line.productoId == null ? line.unidadNombre ?? '' : '',
        gravado: line.gravado ?? true,
        cuentaContable: line.cuentaContable ?? null,
        categoriaActivo: line.categoriaActivo ?? null,
        centroCostoId: line.centroCostoId ?? null,
        productoId: line.productoId, cantidad: line.cantidad, precioUnitario: line.precioUnitario,
        descuento: line.descuento || null, peso: line.peso ?? null,
      });
      this.useOption(group, line.presentacionId != null ? { presentacionId: line.presentacionId }
        : line.unidadId != null ? { unidadId: line.unidadId } : null);
      this.lines.push(group);
    }
    this.chargeForms.clear();
    for (const charge of order.cargos ?? []) this.chargeForms.push(newCharge(charge));
    this.form.controls.sucursalId.setValue(order.sucursal?.id ?? null, { emitEvent: false });
    this.form.patchValue({
      proveedorId: order.proveedorId,
      bodegaDestinoId: order.bodegaDestinoId,
      fechaEmision: fromIsoDate(order.fechaEmision),
      fechaEntregaEsperada: order.fechaEntregaEsperada ? fromIsoDate(order.fechaEntregaEsperada) : null,
      observaciones: order.observaciones ?? '',
      preciosIncluyenIva: order.preciosIncluyenIva ?? false,
      ivaEsCosto: order.ivaAcreditable === false,
    });
  }

  loadBranches(): void {
    this.branchesFailed.set(false);
    this.branchesLoading.set(true);
    this.scopeOptions.branches().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.branches.set(list);
        this.branchesLoading.set(false);
        const control = this.form.controls.sucursalId;
        if (this.orderId === null && control.value === null) {
          const proposed = proposedBranch(list.filter(b => b.activa), this.session.branchId());
          control.setValue(proposed, { emitEvent: false });
          if (proposed === null && this.session.scope()?.sucursales.modo === 'LISTA') {
            this.mustChooseBranch.set(true);
            control.addValidators(Validators.required);
            control.updateValueAndValidity({ emitEvent: false });
          }
        }
        this.refreshWarehouses();
      },
      error: () => {
        this.branchesFailed.set(true);
        this.branchesLoading.set(false);
        this.refreshWarehouses();
      },
    });
  }

  // Waits for the branches and, when editing, for the order: both decide which warehouses apply.
  refreshWarehouses(): void {
    this.warehousesFailed.set(false);
    this.warehousesLoading.set(true);
    if (this.branchesLoading() || (this.orderId !== null && !this.order())) return;
    const branchId = this.form.controls.sucursalId.value;
    this.warehouseQuery.next(branchId ?? (this.mustChooseBranch() ? null : undefined));
  }
}
