import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl, FormArray, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TextareaModule } from 'primeng/textarea';
import { TooltipModule } from 'primeng/tooltip';
import { Observable, Subscription, catchError, debounceTime, distinctUntilChanged, map, merge, of, pairwise, startWith, switchMap, tap } from 'rxjs';
import { DISCOUNT_RULES, lineGross } from './discount';
import { InputTextModule } from 'primeng/inputtext';
import { CATALOGO_UI, COTIZACIONES_VENTA_UI, PEDIDOS_VENTA_UI, PROMOCIONES_UI, SCAN_UI, TIPO_DOCUMENTO_LABELS, VENTAS_UI } from '@core/constants';
import { TagModule } from 'primeng/tag';
import {
  BodegaResponse, ProductStockSource, CalculoVenta, CalculoVentaRequest, LineaVenta, PreparacionLinea, ProblemaVenta, ProductoResponse, ScanFeedback, Sucursal, TipoDescuento, TipoDocumentoVenta, UnidadSeleccion, OpcionUnidad, Venta, CanalVenta, CondicionVenta, CotizacionVentaRequest,
} from '@core/models';
import {
  ProductScanScopeFactory, ProductStockService, PromocionService, ListaPreciosService, CotizacionVentaService, PedidoVentaService, ScanHandlerService, ScanScopeService, ScopeOptionsService, SessionService, VentaService,
} from '@core/services';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { ScanScopeBarComponent } from '@shared/components/scan-scope-bar/scan-scope-bar.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { UnidadPickerComponent } from '@shared/components/unidad-picker/unidad-picker.component';
import { optionBody, optionKey } from '@core/utils/unidad-opcion';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { focusFieldAfterRender } from '@shared/utils/focus-field';
import { UiError, estimateTotals, fromIsoDate, roundQuantity, serverDetail, toIsoDate, PRICE_MESSAGES, MARGIN_CODE, isCreditBlock } from './venta-utils';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { LineIssue, lineIssues } from './line-checks';
import { LotChoice, VentaLotePickerComponent } from './venta-lote-picker.component';
import { VentaCreditoComponent } from './venta-credito.component';
import { OUT_OF_SCOPE_CODE, forbiddenText, readApiError } from '@core/utils/api-error';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { defaultRegister, registerOptions, ruleField } from './registers';
import { showFieldErrors } from '../field-errors';
import { Gs1Data } from '@core/utils/gs1';
import { gs1Summary } from '@core/utils/gs1-summary';
import { warehouseOptions as toWarehouseOptions } from '@core/utils/warehouse-branch';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { DayStartPipe } from '@shared/pipes/day-start.pipe';
import { businessNow } from '@core/utils/business-date';

type LineForm = FormGroup<{
  productoId: FormControl<number | null>;
  unidadId: FormControl<number | null>;
  presentacionId: FormControl<number | null>;
  descripcion: FormControl<string | null>;
  cantidad: FormControl<number | null>;
  precioUnitario: FormControl<number | null>;
  tipoDescuento: FormControl<TipoDescuento>;
  descuento: FormControl<number | null>;
  numeroLote: FormControl<string | null>;
  contenedorId: FormControl<number | null>;
}>;

type SaleForm = FormGroup<{
  puntoVentaId: FormControl<number | null>;
  canal: FormControl<string | null>;
  clienteId: FormControl<number | null>;
  bodegaId: FormControl<number | null>;
  tipoDocumento: FormControl<TipoDocumentoVenta>;
  fecha: FormControl<Date | null>;
  observaciones: FormControl<string>;
  cupon: FormControl<string>;
  vigenteHasta: FormControl<Date | null>;
  condicion: FormControl<CondicionVenta>;
  lineas: FormArray<LineForm>;
}>;

type LineaCapturada = Pick<LineaVenta, 'productoId' | 'unidadId' | 'presentacionId' | 'descripcion' | 'cantidad' | 'precioUnitario'
  | 'descuento' | 'tipoDescuento' | 'descuentoPorcentaje' | 'numeroLote' | 'contenedorId' | 'contenedorCodigo'>;

/** What the capture needs from a saved sale or quote. */
type DocumentoCapturado = Pick<Venta, 'id' | 'numero' | 'version' | 'clienteId' | 'bodegaId' | 'tipoDocumento' | 'fecha' | 'observaciones'
  | 'puntoVenta' | 'canal' | 'cupon'> & {
  estado: string;
  lineas: LineaCapturada[];
  vigenteHasta?: string;
  condicion?: CondicionVenta;
};

const discountWithinAmount = (line: AbstractControl): ValidationErrors | null => {
  const { cantidad, precioUnitario, tipoDescuento, descuento } = (line as LineForm).getRawValue();
  return DISCOUNT_RULES[tipoDescuento].isValid(descuento ?? 0, lineGross(cantidad, precioUnitario)) ? null : { discount: true };
};

const discountBody = (line: { tipoDescuento: TipoDescuento; descuento: number | null }) =>
  DISCOUNT_RULES[line.tipoDescuento].body(line.descuento ?? 0);

const newLine = (): LineForm => new FormGroup({
  productoId: new FormControl<number | null>(null, Validators.required),
  unidadId: new FormControl<number | null>(null),
  presentacionId: new FormControl<number | null>(null),
  descripcion: new FormControl<string | null>(null),
  cantidad: new FormControl<number | null>(null, [Validators.required, Validators.min(0.0001)]),
  precioUnitario: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
  tipoDescuento: new FormControl<TipoDescuento>('MONTO', { nonNullable: true }),
  descuento: new FormControl<number | null>(0, Validators.min(0)),
  numeroLote: new FormControl<string | null>(null),
  contenedorId: new FormControl<number | null>(null),
}, { validators: discountWithinAmount });

interface LineState {
  readonly loading: boolean;
  readonly data: PreparacionLinea | null;
  readonly failed: boolean;
  /** The chosen warehouse is out of the reach of the user. */
  readonly unavailable?: boolean;
}

interface LineView extends LineState {
  readonly selection: UnidadSeleccion | null;
  readonly unitChanged: boolean;
  readonly stock: string;
  readonly vat: string | null;
  readonly priceSource: string | null;
  readonly issues: readonly LineIssue[];
  readonly calculated: LineaVenta | null;
}

// A product may repeat only with another unit or presentation.
const uniqueOptions = (array: AbstractControl): ValidationErrors | null => {
  const keys = (array as FormArray<LineForm>).controls.map(c => c.getRawValue()).filter(l => l.productoId !== null)
    .map(l => `${l.productoId}:${optionKey(l)}`);
  return new Set(keys).size === keys.length ? null : { duplicated: true };
};

@Component({
  selector: 'app-venta-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DayStartPipe, FormFieldComponent, FormSectionComponent, 
    ReactiveFormsModule, ButtonModule, DatePickerModule, FechaInicialDirective, InputNumberModule, InputTextModule, MessageModule, ProgressSpinnerModule,
    SelectModule, SelectButtonModule, TextareaModule, TooltipModule, CurrencyPipe, ProductoPickerComponent,
    TerceroPickerComponent, ScanScopeBarComponent, ScanInputDirective, TagModule, UnidadPickerComponent, VentaLotePickerComponent, VentaCreditoComponent, RequiereDirective,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ editing() ? texts.editTitle : texts.newTitle }}@if (sale()) { <span class="muted"> · {{ sale()!.numero }}</span> }</h1>
        <p>{{ texts.subtitle }}</p>
      </div>
      <p-button [label]="common.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" (onClick)="back()" />
    </div>

    @if (loading()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    } @else if (loadError()) {
      <div role="alert" class="stack">
        <p-message severity="error" [text]="loadError()!" />
        <div><p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="loadSale()" /></div>
      </div>
    } @else {
      <form [formGroup]="form" (ngSubmit)="save()" class="form" novalidate scanInput scanEditableOnly
        (scanned)="scanHandler.handle($event)">
        @if (quote && sale()?.estado === 'ENVIADA') { <p-message class="form-alert" severity="info" [text]="quoteUi.EDIT_SENT_NOTE" /> }
        @if (saveError()) { <p-message class="form-alert" severity="error" [text]="saveError()!" role="alert" /> }

        @if (noRegister()) { <p-message class="form-alert" severity="warn" [text]="place.NO_REGISTER" role="alert" /> }

        <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTION_HEADER">
          <div class="form-grid form-grid--3">
            <app-form-field [label]="ui.CUSTOMER" for="ve-cliente" [control]="form.controls.clienteId" [error]="fieldErrors.of('clienteId')">
              <app-tercero-picker formControlName="clienteId" partyRole="CLIENTE" inputId="ve-cliente" />
            </app-form-field>
            @if (channels().length) {
              <app-form-field [label]="lineUi.CHANNEL" for="ve-canal" [error]="fieldErrors.of('canal')">
                <p-select inputId="ve-canal" [options]="channels()" formControlName="canal" optionLabel="nombre" optionValue="codigo"
                  appendTo="body" />
              </app-form-field>
            }
            @if (showRegister()) {
              <app-form-field [label]="place.REGISTER" for="ve-caja" [control]="form.controls.puntoVentaId"
                [error]="fieldErrors.of('puntoVentaId')" [hint]="place.REGISTER_HINT">
                @if (registersFailed()) {
                  <small class="field-error" role="alert">{{ place.REGISTERS_ERROR }}</small>
                  <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" size="small" (onClick)="loadRegisters()" />
                } @else if (fixedRegister(); as only) {
                  <input pInputText id="ve-caja" class="unit" [value]="only.label" readonly />
                } @else {
                  <p-select inputId="ve-caja" [options]="registers()" formControlName="puntoVentaId" optionLabel="label" optionValue="id"
                    optionDisabled="disabled" [filter]="registers().length > 8" filterBy="label" [placeholder]="place.REGISTER_PLACEHOLDER"
                    appendTo="body" [loading]="registersLoading()" />
                }
              </app-form-field>
            }
            <app-form-field [label]="ui.WAREHOUSE" for="ve-bodega" [control]="form.controls.bodegaId"
              [error]="fieldErrors.of('bodegaId')" [hint]="warehouseNotice()">
              @if (warehousesFailed()) {
                <small class="field-error" role="alert">{{ ui.WAREHOUSES_ERROR }}</small>
                <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" size="small" (onClick)="loadWarehouses()" />
              } @else {
                <p-select inputId="ve-bodega" [options]="warehouseOptions()" [filter]="true" filterBy="label" formControlName="bodegaId" optionLabel="label" optionValue="id"
                  [placeholder]="ui.WAREHOUSE_PLACEHOLDER" appendTo="body" [loading]="warehousesLoading()" />
              }
            </app-form-field>
            <div class="form-field">
              <span class="field-label" id="ve-tipo-label">{{ ui.DOCUMENT_TYPE }}</span>
              <p-selectButton [options]="documentOptions" formControlName="tipoDocumento" optionLabel="label"
                optionValue="value" [allowEmpty]="false" ariaLabelledBy="ve-tipo-label" />
              <small class="field-hint" id="ve-tipo-note">{{ documentNote() }}</small>
            </div>
            <app-form-field [label]="ui.DATE" for="ve-fecha" [control]="form.controls.fecha" [error]="fieldErrors.of('fecha')">
              <p-datepicker appFechaInicial inputId="ve-fecha" formControlName="fecha" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" />
            </app-form-field>
            @if (quote) {
              <app-form-field [label]="quoteUi.VALID_UNTIL" for="ve-vigencia" [control]="form.controls.vigenteHasta" [hint]="quoteUi.VALID_UNTIL_HINT" [error]="fieldErrors.of('vigenteHasta')">
                <p-datepicker appFechaInicial inputId="ve-vigencia" formControlName="vigenteHasta" dateFormat="dd/mm/yy" [showIcon]="true" [showClear]="true"
                  [minDate]="form.controls.fecha.value | dayStart" appendTo="body" />
              </app-form-field>
            }
            <app-form-field [label]="quoteUi.TERMS" for="ve-condicion" [error]="fieldErrors.of('condicion')">
              <p-select inputId="ve-condicion" [options]="termOptions" formControlName="condicion" optionLabel="label" optionValue="value" appendTo="body" />
            </app-form-field>
            @if (form.controls.condicion.value === 'CREDITO') {
              <app-venta-credito class="span-full" [clienteId]="form.controls.clienteId.value" />
            }
            <app-form-field class="span-full" [label]="ui.NOTES" for="ve-notas" [control]="form.controls.observaciones" [error]="fieldErrors.of('observaciones')">
              <textarea id="ve-notas" pTextarea formControlName="observaciones" rows="2" maxlength="500"></textarea>
            </app-form-field>
            <app-form-field [label]="promoUi.COUPON" for="ve-cupon" [control]="form.controls.cupon" [hint]="promoUi.COUPON_HINT" [error]="fieldErrors.of('cupon')">
              <input pInputText id="ve-cupon" formControlName="cupon" maxlength="30" autocomplete="off" />
            </app-form-field>
          </div>
        </app-form-section>

        <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTION_LINES">
          <p-button sectionActions type="button" [label]="ui.ADD_LINE" icon="pi pi-plus" severity="secondary" [outlined]="true" size="small" (onClick)="addLine()" />

          <app-scan-scope-bar [message]="scanUi.SALE" />

          <div class="quick" role="group" [attr.aria-label]="ui.QUICK_TITLE">
            <div class="form-field quick-product">
              <label for="ve-quick-prod">{{ ui.QUICK_PRODUCT }}</label>
              <app-producto-picker #quickPicker [formControl]="quickProduct" inputId="ve-quick-prod" [stock]="offer ? null : stockSource()"
                (picked)="focusQuickQuantity()" />
            </div>
            <div class="form-field quick-qty">
              <label for="ve-quick-qty">{{ ui.QUICK_QUANTITY }}</label>
              <p-inputNumber inputId="ve-quick-qty" [formControl]="quickQuantity" [min]="0" [maxFractionDigits]="4"
                [useGrouping]="false" (keydown.enter)="addQuick(); $event.preventDefault()" />
            </div>
            <p-button type="button" [label]="ui.QUICK_ADD" icon="pi pi-plus" (onClick)="addQuick()" />
            <small class="field-hint quick-hint" role="status">{{ quickNotice() || ui.QUICK_HINT }}</small>
          </div>

          @if (submitted() && lines.hasError('duplicated')) {
            <p class="field-error" role="alert">{{ ui.LINES_DUPLICATED }}</p>
          }
          @if (submitted() && lines.length === 0) {
            <p class="field-error" role="alert">{{ ui.LINES_REQUIRED }}</p>
          }

          <div formArrayName="lineas" class="lines">
            @for (line of lines.controls; track line; let i = $index) {
              <div class="line" [formGroupName]="i">
                <app-form-field class="product" [label]="ui.PRODUCT" [for]="'ve-prod-' + i" [control]="line.controls.productoId" [messages]="stockMessages()"
                  [error]="fieldErrors.of('lineas.' + i + '.productoId')">
                  <app-producto-picker formControlName="productoId" [inputId]="'ve-prod-' + i" [stock]="offer ? null : stockSource()"
                    [removeLabel]="stockUi.REMOVE_LINE" (remove)="removeLine(i)" (availabilityChange)="flagLine(line, $event)" />
                </app-form-field>
                <div class="form-field">
                  <label [for]="'ve-uni-' + i">{{ ui.UNIT }}</label>
                  @if (line.controls.productoId.value !== null) {
                    <app-unidad-picker [inputId]="'ve-uni-' + i" [productoId]="line.controls.productoId.value" uso="venta"
                      [cantidad]="line.controls.cantidad.value" [initial]="initialOf(line)" (selectionChange)="onUnit(line, $event)" />
                  } @else {
                    <input pInputText class="unit" [id]="'ve-uni-' + i" [value]="ui.UNIT_PENDING" readonly />
                  }
                </div>
                <app-form-field [label]="ui.QUANTITY" [for]="'ve-cant-' + i" [control]="line.controls.cantidad" [messages]="{ required: ui.QUANTITY_POSITIVE, min: ui.QUANTITY_POSITIVE }"
                  [error]="fieldErrors.of('lineas.' + i + '.cantidad')">
                  <p-inputNumber [inputId]="'ve-cant-' + i" formControlName="cantidad" [min]="0" [maxFractionDigits]="4" [useGrouping]="false"
                    (keydown.enter)="focusQuick(); $event.preventDefault()" />
                </app-form-field>
                <app-form-field [label]="priceLabel()" [for]="'ve-precio-' + i" [control]="line.controls.precioUnitario" [messages]="priceMessages"
                  [error]="fieldErrors.of('lineas.' + i + '.precioUnitario')">
                  <p-inputNumber [inputId]="'ve-precio-' + i" formControlName="precioUnitario" [min]="0"
                    mode="currency" currency="USD" locale="en-US" [maxFractionDigits]="6" [minFractionDigits]="2" />
                </app-form-field>
                <app-form-field [label]="ui.DISCOUNT" [for]="'ve-desc-' + i" [control]="line.controls.descuento"
                  [error]="fieldErrors.of('lineas.' + i + '.descuento')
                    ?? ((submitted() || line.touched) && (line.hasError('discount') || line.controls.descuento.invalid) ? discounts()[i]?.error ?? null : null)">
                  <div class="discount">
                    <span class="sr-only" [id]="'ve-desc-type-' + i">{{ ui.DISCOUNT_TYPE(i + 1) }}</span>
                    <p-selectButton size="small" [options]="discountTypes" formControlName="tipoDescuento" optionLabel="label"
                      optionValue="value" [allowEmpty]="false" [ariaLabelledBy]="'ve-desc-type-' + i" />
                    @if (discounts()[i]?.percent) {
                      <p-inputNumber [inputId]="'ve-desc-' + i" formControlName="descuento" [min]="0" [max]="100"
                        [maxFractionDigits]="4" suffix=" %" [inputStyle]="{ width: '100%' }" />
                    } @else {
                      <p-inputNumber [inputId]="'ve-desc-' + i" formControlName="descuento" [min]="0"
                        mode="currency" currency="USD" locale="en-US" [maxFractionDigits]="2" [minFractionDigits]="2"
                        [inputStyle]="{ width: '100%' }" />
                    }
                  </div>
                  @if (discounts()[i]?.percent) {
                    <small class="muted" role="status">= {{ discounts()[i]!.amount | currency: 'USD' : 'symbol' : '1.2-2' }}</small>
                  }
                </app-form-field>
                <div class="form-field subtotal">
                  <span class="label">{{ ui.AMOUNT }}</span>
                  <strong>{{ amounts()[i] | currency: 'USD' : 'symbol' : '1.2-2' }}</strong>
                </div>
                @if (lotPickers()[i]; as lot) {
                  <app-venta-lote-picker class="lot" [inputId]="'ve-lote-' + i" [productoId]="lot.productoId" [bodegaId]="lot.bodegaId"
                    [numeroLote]="lot.numeroLote" [contenedorId]="lot.contenedorId" [contenedorCodigo]="savedContainer(line)"
                    [cantidadBase]="lot.cantidadBase" [unidad]="lot.unidad" (choose)="chooseLot(line, $event)" />
                }

                <p-button icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true"
                  [pTooltip]="ui.REMOVE_LINE" [ariaLabel]="ui.REMOVE_LINE + ' ' + (i + 1)" (onClick)="removeLine(i)" />

                @if (views()[i]; as view) {
                  <div class="line-info" aria-live="polite">
                    @if (view.loading) {
                      <span class="muted"><i class="pi pi-spin pi-spinner" aria-hidden="true"></i> {{ lineUi.PREPARING }}</span>
                    } @else if (view.failed) {
                      <span class="field-error">{{ view.unavailable ? place.WAREHOUSE_UNAVAILABLE : lineUi.PREPARE_ERROR }}</span>
                      <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" [text]="true" size="small" (onClick)="prepare(line)" />
                    } @else if (view.data) {
                      @if (!flagged().has(line)) { <span class="muted">{{ view.stock }}</span> }
                      @if (view.vat) { <p-tag severity="secondary" [value]="view.vat" /> }
                      @if (view.priceSource) { <p-tag severity="info" [value]="view.priceSource" /> }
                    }
                    @if (view.unitChanged) { <span class="issue issue--warn">{{ lineUi.UNIT_CHANGED }}</span> }
                    @if (view.data?.kit) { <p-tag severity="secondary" [value]="promoUi.KIT" /> }
                    @for (promo of view.calculated?.promociones ?? []; track promo.promocionId) {
                      <p-tag severity="success" icon="pi pi-percentage"
                        [value]="promoUi.PROMOTION(promo.nombre, (promo.descuento | currency: 'USD' : 'symbol' : '1.2-2') ?? '')" />
                    }
                    @for (issue of view.issues; track issue.text) {
                      @if (issue.text !== lineUi.NO_STOCK || !flagged().has(line)) {
                      <span class="issue" [class.issue--error]="issue.severity === 'error'">
                        <i class="pi" [class.pi-exclamation-circle]="issue.severity === 'error'"
                          [class.pi-info-circle]="issue.severity === 'info'" aria-hidden="true"></i> {{ issue.text }}
                      </span>
                      }
                    }
                    @if (serverProblem(i, line.controls.productoId.value); as problem) {
                      <span class="issue issue--error" role="alert">{{ problem }}</span>
                    }
                  </div>
                }
              </div>
            }
          </div>

          <aside class="preview" [attr.aria-label]="ui.PREVIEW_TITLE">
            <h3>{{ ui.PREVIEW_TITLE }}</h3>
            <dl>
              @if (calculation(); as c) {
                @if (c.ahorro > 0) { <div class="savings"><dt>{{ promoUi.SAVINGS }}</dt><dd>{{ c.ahorro | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div> }
                @if (c.exento > 0) { <div><dt>{{ promoUi.EXEMPT }}</dt><dd>{{ c.exento | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div> }
                @if (c.noSujeto > 0) { <div><dt>{{ promoUi.NOT_SUBJECT }}</dt><dd>{{ c.noSujeto | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div> }
              }
              <div><dt>{{ ui.SUBTOTAL }}</dt><dd>{{ totals().subtotal | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
              <div><dt>{{ ui.VAT }}</dt><dd>{{ totals().iva | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
              <div class="grand"><dt>{{ ui.TOTAL }}</dt><dd>{{ totals().total | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
            </dl>
            <small class="muted" role="status">{{ calculating() ? promoUi.CALCULATING : calculation() ? promoUi.CALCULATED : ui.PREVIEW_NOTE }}</small>
            @if (calculation()?.problemaCupon; as problem) { <p-message severity="warn" [text]="problem" role="alert" /> }
            @if (calculation()?.requiereAutorizacion) { <p-message severity="warn" [text]="authorizationWarning()" role="alert" /> }
          </aside>
        </app-form-section>

        @if (submitted() && form.invalid) { <p-message severity="warn" [text]="ui.INVALID_SUMMARY" role="alert" /> }
        @if (outOfStock()) {
          <p-message severity="warn" [text]="ui.OUT_OF_STOCK_BLOCKED" role="status" />
        } @else if (blocked()) {
          <p-message severity="warn" [text]="ui.CONFIRM_BLOCKED" role="status" />
        }

        <div class="form-actions form-actions--sticky">
          <p-button [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="back()" />
          <p-button type="submit" icon="pi pi-save" severity="secondary" [outlined]="true"
            [label]="editing() ? common.SAVE : texts.create" [loading]="saving()" [disabled]="outOfStock()" />
          @if (!offer) {
            <p-button *appRequiere="'ventas.venta.confirmar'" type="button" icon="pi pi-check" [label]="editing() ? ui.SAVE_AND_CONFIRM : ui.CREATE_AND_CONFIRM"
              [disabled]="saving() || blocked() || preparing()" (onClick)="save(true)" />
          }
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
    .quick { display: flex; flex-wrap: wrap; align-items: end; gap: 0.75rem; margin-bottom: 1rem; }
    .quick-product { flex: 1 1 18rem; }
    .quick-qty { flex: 0 1 9rem; }
    .quick-hint { flex-basis: 100%; }
    .unit { width: 100%; background: var(--p-content-hover-background); }
    .line-info { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1rem; font-size: 0.875rem; }
    .issue { color: var(--p-text-muted-color); }
    .issue--error { color: var(--danger-text); font-weight: 600; }
    .issue--warn { color: var(--p-orange-700); }
    :host-context(html.app-dark) .issue--error { color: var(--p-red-400); }
    :host-context(html.app-dark) .issue--warn { color: var(--p-orange-400); }
    .lot { grid-column: 1 / -1; max-width: 36rem; }
    .subtotal { justify-content: center; }
    .discount { display: flex; flex-wrap: wrap; gap: 0.35rem; }
    .discount p-inputNumber { flex: 1 1 6rem; min-width: 0; }
    .preview .savings { color: var(--p-green-500); font-weight: 600; }
    .preview {
      margin: 1rem 0 0 auto; width: min(24rem, 100%); padding: 1rem;
      border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius);
      display: flex; flex-direction: column; gap: 0.5rem;
    }
    .preview h3 { margin: 0; font-size: 1rem; }
    .preview dl { margin: 0; display: flex; flex-direction: column; gap: 0.35rem; }
    .preview dl > div { display: flex; justify-content: space-between; gap: 1rem; }
    .preview dd { margin: 0; }
    .preview .grand { font-size: 1.1rem; font-weight: 600; border-top: 1px solid var(--p-content-border-color); padding-top: 0.5rem; }
    @container (min-width: 60rem) {
      .line {
        grid-template-columns: minmax(11rem, 1.9fr) minmax(0, 1fr) minmax(0, 1.2fr) minmax(12rem, 1.5fr) minmax(0, .9fr) auto;
      }
      .product { grid-column: 1 / -1; }
      .subtotal { padding-top: 1.7rem; }
      .line > p-button { margin-top: 1.5rem; }
      .lot { order: 1; }
      .line-info { order: 2; }
    }
  `,
})
export class VentaFormPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ventas = inject(VentaService);
  private readonly scopeOptions = inject(ScopeOptionsService);
  private readonly session = inject(SessionService);
  private readonly promociones = inject(PromocionService);
  private readonly lists = inject(ListaPreciosService);
  readonly channels = signal<CanalVenta[]>([]);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly scanScopes = inject(ScanScopeService);
  private readonly scanFactory = inject(ProductScanScopeFactory);
  private readonly productStock = inject(ProductStockService);
  readonly scanHandler = inject(ScanHandlerService);

  readonly scanUi = SCAN_UI.SCOPE;
  readonly stockUi = CATALOGO_UI.PICKER.STOCK;
  private readonly quickPicker = viewChild<ProductoPickerComponent>('quickPicker');
  readonly promoUi = PROMOCIONES_UI.SALE;
  readonly ui = VENTAS_UI.FORM;
  readonly priceMessages = PRICE_MESSAGES;
  readonly discountTypes = [...VENTAS_UI.FORM.DISCOUNT_TYPES];
  readonly common = VENTAS_UI.COMMON;
  readonly lineUi = VENTAS_UI.LINE;
  readonly documentOptions = (Object.keys(TIPO_DOCUMENTO_LABELS) as TipoDocumentoVenta[])
    .map(value => ({ value, label: TIPO_DOCUMENTO_LABELS[value] }));

  // The same capture serves a sale, a quote and an order; only the sale requires stock and lots now.
  private readonly kind = (this.route.snapshot.data?.['documento'] ?? 'venta') as 'venta' | 'cotizacion' | 'pedido';
  readonly quote = this.kind === 'cotizacion';
  readonly offer = this.kind !== 'venta';
  private readonly cotizaciones = this.quote ? inject(CotizacionVentaService) : null;
  private readonly pedidos = this.kind === 'pedido' ? inject(PedidoVentaService) : null;
  private readonly home = { venta: '/ventas/ventas', cotizacion: '/ventas/cotizaciones', pedido: '/ventas/pedidos' }[this.kind];
  readonly texts = {
    venta: {
      newTitle: VENTAS_UI.FORM.NEW_TITLE, editTitle: VENTAS_UI.FORM.EDIT_TITLE, subtitle: VENTAS_UI.FORM.SUBTITLE,
      create: VENTAS_UI.COMMON.CREATE, created: VENTAS_UI.FORM.CREATED, updated: VENTAS_UI.FORM.UPDATED,
      notEditable: VENTAS_UI.FORM.NOT_EDITABLE, notFound: VENTAS_UI.DETAIL.NOT_FOUND,
    },
    cotizacion: {
      newTitle: COTIZACIONES_VENTA_UI.NEW_TITLE, editTitle: COTIZACIONES_VENTA_UI.EDIT_TITLE, subtitle: COTIZACIONES_VENTA_UI.FORM_SUBTITLE,
      create: COTIZACIONES_VENTA_UI.CREATE, created: COTIZACIONES_VENTA_UI.CREATED, updated: COTIZACIONES_VENTA_UI.UPDATED,
      notEditable: COTIZACIONES_VENTA_UI.NOT_EDITABLE, notFound: COTIZACIONES_VENTA_UI.NOT_FOUND,
    },
    pedido: {
      newTitle: PEDIDOS_VENTA_UI.NEW_TITLE, editTitle: PEDIDOS_VENTA_UI.EDIT_TITLE, subtitle: PEDIDOS_VENTA_UI.FORM_SUBTITLE,
      create: PEDIDOS_VENTA_UI.CREATE, created: PEDIDOS_VENTA_UI.CREATED, updated: PEDIDOS_VENTA_UI.UPDATED,
      notEditable: PEDIDOS_VENTA_UI.NOT_EDITABLE, notFound: PEDIDOS_VENTA_UI.NOT_FOUND,
    },
  }[this.kind];
  readonly quoteUi = COTIZACIONES_VENTA_UI;
  readonly termOptions = (Object.keys(COTIZACIONES_VENTA_UI.TERMS_LABELS) as CondicionVenta[])
    .map(value => ({ value, label: COTIZACIONES_VENTA_UI.TERMS_LABELS[value] }));
  readonly saleId = Number(this.route.snapshot.paramMap.get('id')) || null;
  readonly editing = signal(this.saleId !== null);
  readonly sale = signal<DocumentoCapturado | null>(null);
  readonly loading = signal(this.saleId !== null);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly submitted = signal(false);
  readonly warehouses = signal<BodegaResponse[]>([]);
  readonly warehousesLoading = signal(true);
  readonly warehousesFailed = signal(false);
  readonly warehouseOptions = computed(() => toWarehouseOptions(this.warehouses()));
  private readonly states = signal<ReadonlyMap<LineForm, LineState>>(new Map());
  private readonly problems = signal<readonly ProblemaVenta[]>([]);
  private readonly selections = signal<ReadonlyMap<LineForm, UnidadSeleccion | null>>(new Map());
  private readonly fallbacks = signal<ReadonlySet<LineForm>>(new Set());
  private readonly initialOptions = new WeakMap<LineForm, OpcionUnidad>();
  // The option each line was last priced in.
  private readonly pricedOptions = new WeakMap<LineForm, string>();
  // Lines whose picker already answered once.
  private readonly answered = new WeakSet<LineForm>();
  private nextOption: OpcionUnidad | null = null;
  // Survives the reloads of the line, so the lot selector does not blink when the header changes.
  private readonly kits = signal<ReadonlyMap<LineForm, { productoId: number; kit: boolean }>>(new Map());
  private readonly savedContainers = new WeakMap<LineForm, string | null>();
  // Toggling the type back returns the typed value instead of a rounded conversion of it.
  private readonly converted = new WeakMap<LineForm, { from: number; to: number; gross: number }>();
  private readonly maxDiscount = signal<number | null>(null);
  readonly calculation = signal<CalculoVenta | null>(null);
  readonly calculating = signal(false);
  readonly quickNotice = signal<string | null>(null);
  readonly quickProduct = new FormControl<number | null>(null);
  readonly quickQuantity = new FormControl<number | null>(1);

  readonly form: SaleForm = new FormGroup({
    puntoVentaId: new FormControl<number | null>(null),
    canal: new FormControl<string | null>(null),
    clienteId: new FormControl<number | null>(null, Validators.required),
    bodegaId: new FormControl<number | null>(null, Validators.required),
    tipoDocumento: new FormControl<TipoDocumentoVenta>('01', { nonNullable: true }),
    fecha: new FormControl<Date | null>(businessNow(), Validators.required),
    observaciones: new FormControl('', { nonNullable: true, validators: Validators.maxLength(500) }),
    cupon: new FormControl('', { nonNullable: true, validators: Validators.maxLength(30) }),
    vigenteHasta: new FormControl<Date | null>(null),
    condicion: new FormControl<CondicionVenta>('CONTADO', { nonNullable: true }),
    lineas: new FormArray<LineForm>([], { validators: uniqueOptions }),
  });

  get lines(): FormArray<LineForm> { return this.form.controls.lineas; }

  readonly place = VENTAS_UI.ESTABLISHMENT;
  readonly fieldErrors = serverFieldErrors([this.form], { descuentoPorcentaje: 'descuento' });
  private readonly branches = signal<readonly Sucursal[]>([]);
  readonly registersLoading = signal(true);
  readonly registersFailed = signal(false);
  readonly warehouseNotice = signal<string | null>(null);
  private readonly savedRegister = signal<number | null>(null);
  // The active branch narrows the choice; the register of a saved sale stays.
  readonly registers = computed(() => {
    const active = this.session.branchId();
    const saved = this.savedRegister();
    return registerOptions(this.branches(), saved)
      .filter(option => active === null || option.branchId === active || option.id === saved);
  });
  readonly noRegister = computed(() => {
    const scope = this.session.scope();
    const restricted = this.session.branchId() !== null
      || scope?.sucursales.modo === 'LISTA' || scope?.puntosVenta.modo === 'LISTA';
    return restricted && !this.registersLoading() && !this.registersFailed()
      && !this.registers().some(option => !option.disabled);
  });
  // With a single register there is nothing to choose.
  readonly fixedRegister = computed(() => {
    const options = this.registers();
    return options.length === 1 && !options[0].disabled ? options[0] : null;
  });
  readonly showRegister = computed(() => this.registersLoading() || this.registersFailed() || this.registers().length > 0);
  private warehouseBranch: number | null | undefined;
  private warehouseRequest?: Subscription;

  private readonly value = toSignal(
    this.form.valueChanges.pipe(startWith(null), map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );
  private readonly saleWarehouse = computed(() => this.value().bodegaId);
  readonly stockSource = computed((): ProductStockSource => {
    const id = this.saleWarehouse();
    return this.productStock.forSale(id, this.warehouses().find(w => w.id === id)?.nombre ?? '');
  });
  readonly stockMessages = computed(() => ({ sinExistencias: this.stockUi.FIELD(this.stockSource().warehouseName) }));
  readonly documentNote = computed(() => this.value().tipoDocumento === '01' ? this.ui.DOCUMENT_NOTE_01 : this.ui.DOCUMENT_NOTE_03);
  readonly priceLabel = computed(() => this.value().tipoDocumento === '01' ? this.ui.UNIT_PRICE_WITH_VAT : this.ui.UNIT_PRICE_NO_VAT);
  readonly authorizationWarning = computed(() => {
    const limit = this.maxDiscount();
    return limit === null ? this.promoUi.NEEDS_AUTHORIZATION : this.promoUi.OVER_LIMIT(limit);
  });
  readonly discounts = computed(() => this.value().lineas.map(l => {
    const percent = l.tipoDescuento === 'PORCENTAJE';
    return {
      percent,
      amount: DISCOUNT_RULES[l.tipoDescuento].amount(l.descuento ?? 0, lineGross(l.cantidad, l.precioUnitario)),
      error: percent ? this.ui.DISCOUNT_PERCENT_INVALID : this.ui.DISCOUNT_INVALID,
    };
  }));
  // The calculation answers in the order of the request.
  private calculatedLine(index: number): LineaVenta | null {
    return this.calculation()?.lineas[index] ?? null;
  }
  readonly amounts = computed(() => this.value().lineas.map((l, index) => this.calculatedLine(index)?.importe
    ?? Math.max(0, roundQuantity(lineGross(l.cantidad, l.precioUnitario) - this.discounts()[index].amount))));
  // The server calculation wins: it knows the promotions and the VAT treatment of each product.
  readonly totals = computed(() => this.calculation() ?? estimateTotals(this.value().tipoDocumento, this.amounts()));
  readonly views = computed((): (LineView | null)[] => {
    const states = this.states();
    const selections = this.selections();
    const fallbacks = this.fallbacks();
    const value = this.value();
    const requested = new Map<number, number>();
    this.lines.controls.forEach((line, index) => {
      const { productoId, cantidad } = value.lineas[index] ?? {};
      if (productoId == null) return;
      const selection = selections.get(line);
      const base = selection?.cantidadBase ?? (cantidad ?? 0) * (selection?.factor ?? states.get(line)?.data?.factor ?? 1);
      requested.set(productoId, roundQuantity((requested.get(productoId) ?? 0) + base));
    });
    return this.lines.controls.map((line, index) => {
      const state = states.get(line);
      if (!state) return null;
      const data = state.data;
      return {
        ...state,
        selection: selections.get(line) ?? null,
        unitChanged: fallbacks.has(line),
        stock: !data ? '' : data.existencias !== null
          ? data.kit ? this.lineUi.BUILDABLE(data.existencias) : this.lineUi.STOCK(data.existencias, this.baseName(data))
          : value.bodegaId === null ? this.lineUi.PICK_WAREHOUSE : this.lineUi.STOCK_UNKNOWN,
        vat: data?.tratamientoIva ? this.lineUi.VAT[data.tratamientoIva] : null,
        priceSource: !data ? null : data.precioListaSugerido ? this.lineUi.SUGGESTED_PRICE
          : data.listaPrecioNombre ? this.lineUi.PRICE_LIST(data.listaPrecioNombre)
          : data.origenPrecio ? this.lineUi.PRICE_SOURCE[data.origenPrecio] : this.lineUi.NO_PRICE,
        issues: data ? lineIssues(data, requested.get(data.productoId) ?? null) : [],
        calculated: this.calculatedLine(index),
      };
    });
  });
  // A kit leaves by its components, so it never offers a lot.
  readonly lotPickers = computed(() => {
    const value = this.value();
    const kits = this.kits();
    const views = this.views();
    const flagged = this.flagged();
    return this.lines.controls.map((line, index) => {
      if (this.offer) return null;
      const data = value.lineas[index];
      const known = kits.get(line);
      if (!data || data.productoId === null || value.bodegaId === null || known?.productoId !== data.productoId || known.kit || flagged.has(line)) return null;
      const view = views[index];
      return {
        productoId: data.productoId,
        bodegaId: value.bodegaId,
        numeroLote: data.numeroLote,
        contenedorId: data.contenedorId,
        cantidadBase: view?.selection?.cantidadBase ?? null,
        unidad: view?.data ? this.baseName(view.data) : '',
      };
    });
  });
  private readonly unitsNotReady = computed(() => {
    const selections = this.selections();
    return this.value().lineas.some((l, index) => {
      const selection = selections.get(this.lines.at(index));
      return l.productoId !== null && (!selection || !!selection.error);
    });
  });
  // A draft must not hold lines that the warehouse cannot serve.
  readonly flagged = signal<ReadonlySet<LineForm>>(new Set());
  readonly outOfStock = computed(() => {
    if (this.offer) return false;
    this.value();
    const flagged = this.flagged();
    return this.lines.controls.some(line => flagged.has(line))
      || this.views().some(view => view?.data != null && view.data.existencias !== null && view.data.existencias <= 0);
  });
  readonly preparing = computed(() => this.views().some(view => view?.loading));
  readonly blocked = computed(() => this.views().some(view => view?.failed || view?.issues.some(i => i.blocksConfirm)));

  // New key per unique body: the same key is only reused when retrying an identical submission.
  private idempotencyKey = crypto.randomUUID();
  private lastSubmitted = '';
  private filling = false;
  private confirmAfterSave = false;
  private requestSequence = 0;
  private readonly latestRequest = new WeakMap<LineForm, number>();

  constructor() {
    this.scanScopes.bind(this.scanFactory.create((product, data) => this.addScanned(product, data)), () => !this.loading() && !this.loadError());
    this.loadWarehouses();
    this.loadRegisters();
    this.loadChannels();
    this.form.controls.puntoVentaId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.warehouseNotice.set(null);
      this.syncWarehouses();
    });
    this.form.controls.bodegaId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(id => { if (id !== null) { this.warehouseNotice.set(null); } });
    this.promociones.configuracion().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: config => this.maxDiscount.set(config.descuentoMaximo),
      error: () => undefined,
    });
    const header = this.form.controls;
    merge(header.clienteId.valueChanges, header.bodegaId.valueChanges, header.tipoDocumento.valueChanges,
      header.fecha.valueChanges, header.canal.valueChanges, header.puntoVentaId.valueChanges)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => { if (!this.filling) { this.lines.controls.forEach(line => this.prepare(line)); } });
    header.bodegaId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => { if (!this.filling) { this.lines.controls.forEach(line => this.chooseLot(line, null)); } });
    // The product waiting in the quick field may not exist in the new warehouse.
    header.bodegaId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.quickProduct.reset(null);
      this.quickNotice.set(null);
      this.clearNotices();
    });
    this.quickProduct.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      if (id !== null) { this.clearNotices(); }
    });
    this.watchCalculation();
    if (this.saleId !== null) { this.loadSale(); }
  }

  private watchCalculation(): void {
    this.form.valueChanges.pipe(
      map(() => this.calculationRequest()),
      tap(() => this.calculation.set(null)),
      debounceTime(300),
      switchMap(request => {
        if (!request) return of(null);
        this.calculating.set(true);
        return this.ventas.calcular(request).pipe(catchError(() => of(null)));
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(result => {
      this.calculating.set(false);
      this.calculation.set(result);
    });
  }

  calculationRequest(): CalculoVentaRequest | null {
    const v = this.form.getRawValue();
    const complete = v.lineas.every(l => l.productoId !== null && !!l.cantidad && l.precioUnitario !== null);
    if (!v.lineas.length || !complete || this.lines.hasError('duplicated')) return null;
    return {
      clienteId: v.clienteId,
      bodegaId: v.bodegaId,
      tipoDocumento: v.tipoDocumento,
      cupon: v.cupon.trim() || null,
      ventaId: this.offer ? null : this.saleId,
      ...(v.canal !== null ? { canal: v.canal } : {}),
      ...(v.puntoVentaId !== null ? { puntoVentaId: v.puntoVentaId } : {}),
      lineas: v.lineas.map(l => ({
        productoId: l.productoId!, ...optionBody(l), cantidad: l.cantidad!, precioUnitario: l.precioUnitario!,
        ...discountBody(l),
      })),
    };
  }

  addLine(): LineForm {
    const line = newLine();
    line.controls.productoId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.filling) { return; }
      this.clearNotices();
      this.useOption(line, this.nextOption);
      this.chooseLot(line, null);
      line.controls.precioUnitario.markAsPristine();
      line.controls.precioUnitario.reset(null);
      this.prepare(line);
    });
    line.controls.tipoDescuento.valueChanges
      .pipe(startWith(line.controls.tipoDescuento.value), pairwise(), takeUntilDestroyed(this.destroyRef))
      .subscribe(([previous, next]) => { if (!this.filling && previous !== next) { this.convertDiscount(line, previous, next); } });
    // Scales depend on the quantity; a price typed by the user stays.
    line.controls.cantidad.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => { if (!this.filling && this.lines.controls.includes(line)) { this.prepare(line); } });
    this.lines.push(line);
    return line;
  }

  private convertDiscount(line: LineForm, previous: TipoDescuento, next: TipoDescuento): void {
    const { cantidad, precioUnitario, descuento } = line.getRawValue();
    const gross = lineGross(cantidad, precioUnitario);
    const value = descuento ?? 0;
    // Without quantity or price there is nothing to convert against: the number stays.
    if (!value || !gross) return;
    const memo = this.converted.get(line);
    const result = memo?.to === value && memo.gross === gross
      ? memo.from
      : DISCOUNT_RULES[next].fromAmount(DISCOUNT_RULES[previous].amount(value, gross), gross);
    this.converted.set(line, { from: value, to: result, gross });
    line.controls.descuento.setValue(result);
  }

  flagLine(line: LineForm, unavailable: boolean): void {
    this.flagged.update(current => {
      const next = new Set(current);
      if (unavailable) { next.add(line); } else { next.delete(line); }
      return next;
    });
  }

  addQuick(): void {
    // Chosen while its stock was still being checked.
    if (this.quickProduct.hasError('sinExistencias')) {
      this.quickNotice.set(this.stockUi.FIELD(this.stockSource().warehouseName));
      return;
    }
    const productId = this.quickProduct.value;
    const quantity = this.quickQuantity.value;
    if (productId === null || !quantity || quantity <= 0) {
      focusFieldAfterRender(this.injector, productId === null ? 've-quick-prod' : 've-quick-qty');
      return;
    }
    const { index, total } = this.addProduct(productId, quantity);
    this.quickNotice.set(this.ui.QUICK_ADDED(index + 1, total));
    this.quickProduct.reset(null);
    this.quickQuantity.reset(1);
    this.focusQuick();
  }

  focusQuick(): void { focusFieldAfterRender(this.injector, 've-quick-prod'); }

  focusQuickQuantity(): void { focusFieldAfterRender(this.injector, 've-quick-qty'); }

  chooseLot(line: LineForm, choice: LotChoice | null): void {
    line.patchValue({ numeroLote: choice?.numeroLote ?? null, contenedorId: choice?.contenedorId ?? null });
  }

  savedContainer(line: LineForm): string | null {
    return this.savedContainers.get(line) ?? null;
  }

  initialOf(line: LineForm): OpcionUnidad | null {
    return this.initialOptions.get(line) ?? null;
  }

  onUnit(line: LineForm, selection: UnidadSeleccion | null): void {
    this.selections.update(current => new Map(current).set(line, selection));
    if (!selection) return;
    const key = optionKey(selection)!;
    const priced = this.pricedOptions.get(line);
    this.pricedOptions.set(line, key);
    const firstAnswer = !this.answered.has(line);
    this.answered.add(line);
    const { unidadId, presentacionId } = line.controls;
    if (unidadId.value !== (selection.unidadId ?? null) || presentacionId.value !== (selection.presentacionId ?? null)) {
      unidadId.setValue(selection.unidadId ?? null, { emitEvent: false });
      presentacionId.setValue(selection.presentacionId ?? null);
    }
    if (priced === undefined || priced === key) return;
    // A different first answer means the requested option is not offered for sale.
    this.setFallback(line, firstAnswer);
    // A price typed for another unit no longer applies.
    line.controls.precioUnitario.markAsPristine();
    line.controls.precioUnitario.setValue(null);
    this.prepare(line);
  }

  private useOption(line: LineForm, option: OpcionUnidad | null): void {
    this.answered.delete(line);
    const key = option && optionKey(option);
    if (option && key) {
      this.initialOptions.set(line, option);
      this.pricedOptions.set(line, key);
    } else {
      this.initialOptions.delete(line);
      this.pricedOptions.delete(line);
    }
    line.controls.unidadId.setValue(option?.unidadId ?? null, { emitEvent: false });
    line.controls.presentacionId.setValue(option?.presentacionId ?? null, { emitEvent: false });
    this.selections.update(current => new Map(current).set(line, null));
    this.setFallback(line, false);
  }

  private setFallback(line: LineForm, value: boolean): void {
    this.fallbacks.update(current => {
      const next = new Set(current);
      if (value) { next.add(line); } else { next.delete(line); }
      return next;
    });
  }

  private baseName(data: PreparacionLinea): string {
    return data.opciones?.find(o => o.presentacionId === null && o.unidadId === data.unidadBaseId)?.nombre
      ?? (data.factor === undefined || data.factor === 1 ? data.unidadNombre ?? '' : '');
  }

  // What was said about a previous read no longer applies.
  private clearNotices(): void {
    this.scanScopes.clear();
    this.quickPicker()?.clearMessage();
  }

  private addProduct(productId: number, quantity: number, presentationId?: number): { index: number; total: number; added: boolean } {
    this.clearNotices();
    let index = this.lines.controls.findIndex(line => {
      const { productoId, unidadId, presentacionId } = line.getRawValue();
      if (productoId !== productId) return false;
      if (presentationId !== undefined) return presentacionId === presentationId;
      const base = this.states().get(line)?.data?.unidadBaseId;
      return presentacionId === null && (unidadId === null || base === undefined || unidadId === base);
    });
    if (index >= 0) {
      const line = this.lines.at(index);
      const total = roundQuantity((line.controls.cantidad.value ?? 0) + quantity);
      line.controls.cantidad.setValue(total);
      return { index, total, added: false };
    }
    index = this.lines.controls.findIndex(line => line.controls.productoId.value === null);
    const line = index >= 0 ? this.lines.at(index) : this.addLine();
    if (index < 0) { index = this.lines.length - 1; }
    line.controls.cantidad.setValue(quantity);
    this.nextOption = presentationId === undefined ? null : { presentacionId: presentationId };
    line.controls.productoId.setValue(productId);
    this.nextOption = null;
    return { index, total: quantity, added: true };
  }

  private addScanned(product: ProductoResponse, data?: Gs1Data): ScanFeedback | Observable<ScanFeedback> {
    const presentation = product.presentacion;
    if (presentation && !presentation.activo) {
      return { severity: 'warn', text: SCAN_UI.SCOPE.INACTIVE(`${product.sku} · ${presentation.nombre}`) };
    }
    const source = this.stockSource();
    if (source.warehouseId === null) {
      return { severity: 'warn', text: CATALOGO_UI.PICKER.STOCK.PICK_WAREHOUSE };
    }
    return source.load([product.id]).pipe(map((found): ScanFeedback => found.get(product.id)?.available === false
      ? { severity: 'warn', text: CATALOGO_UI.PICKER.STOCK.REJECTED(`${product.sku} · ${product.nombre}`, source.warehouseName) }
      : this.addRead(product, data)));
  }

  private addRead(product: ProductoResponse, data?: Gs1Data): ScanFeedback {
    const presentation = product.presentacion;
    const { index, total, added } = this.addProduct(product.id, 1, presentation?.id);
    focusFieldAfterRender(this.injector, `ve-cant-${index}`);
    const label = presentation ? `${product.sku} · ${presentation.nombre}` : product.sku;
    const feedback: ScanFeedback = {
      severity: 'success',
      text: added ? SCAN_UI.SCOPE.ADDED(label) : SCAN_UI.SCOPE.INCREASED(label, total),
    };
    const lot = gs1Summary(data && { batch: data.batch, expiry: data.expiry });
    // The read lot is not chosen for the user: it may not be in this warehouse.
    return lot ? { severity: 'info', text: `${feedback.text} ${lot}. ${this.lineUi.SCANNED_LOT}` } : feedback;
  }

  // The suggested price only fills a price the user has not typed.
  prepare(line: LineForm): void {
    const productoId = line.controls.productoId.value;
    if (productoId === null) {
      this.states.update(current => { const next = new Map(current); next.delete(line); return next; });
      return;
    }
    const header = this.form.getRawValue();
    const request = ++this.requestSequence;
    this.latestRequest.set(line, request);
    this.setState(line, { loading: true, data: null, failed: false });
    this.ventas.preparacion({
      productoId,
      ...optionBody(line.getRawValue()),
      clienteId: header.clienteId,
      bodegaId: header.bodegaId,
      tipoDocumento: header.tipoDocumento,
      fecha: header.fecha ? toIsoDate(header.fecha) : null,
      canal: header.canal,
      puntoVentaId: header.puntoVentaId,
      cantidad: line.controls.cantidad.value,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => {
        if (this.latestRequest.get(line) !== request) { return; }
        this.setState(line, { loading: false, data, failed: false });
        this.kits.update(current => new Map(current).set(line, { productoId, kit: !!data.kit }));
        if (data.kit) { this.chooseLot(line, null); }
        if (line.controls.unidadId.value === null && line.controls.presentacionId.value === null) {
          line.controls.unidadId.setValue(data.unidadId);
        }
        const price = line.controls.precioUnitario;
        if (!price.dirty) { price.setValue(data.precioSugerido); }
      },
      error: (err: UiError) => {
        if (this.latestRequest.get(line) !== request) { return; }
        const unavailable = readApiError(err).codigo === OUT_OF_SCOPE_CODE;
        this.setState(line, { loading: false, data: null, failed: true, unavailable });
      },
    });
  }

  private setState(line: LineForm, state: LineState): void {
    this.states.update(current => new Map(current).set(line, state));
  }

  serverProblem(index: number, productId: number | null): string | null {
    return productId === null ? null : this.problems()
      .find(p => p.linea === null ? p.productoId === productId : p.linea === index + 1)?.mensaje ?? null;
  }

  removeLine(index: number): void { this.lines.removeAt(index); }
  back(): void {
    void this.router.navigate(this.saleId !== null ? [this.home, this.saleId] : [this.home]);
  }

  loadSale(): void {
    if (this.saleId === null) { return; }
    this.loading.set(true);
    this.loadError.set(null);
    const source: Observable<DocumentoCapturado> = this.cotizaciones?.obtener(this.saleId) ?? this.pedidos?.obtener(this.saleId)
      ?? this.ventas.obtener(this.saleId);
    source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: sale => {
        const editable = sale.estado === 'BORRADOR' || (this.quote && sale.estado === 'ENVIADA');
        if (!editable) {
          this.loadError.set(this.texts.notEditable);
          this.loading.set(false);
          return;
        }
        this.sale.set(sale);
        this.fill(sale);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.loadError.set(err.status === 404 ? this.texts.notFound : err.userMessage ?? this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  save(confirm = false): void {
    if (this.outOfStock()) { return; }
    if (confirm && (this.blocked() || this.preparing())) { return; }
    this.confirmAfterSave = confirm;
    this.submitted.set(true);
    this.saveError.set(null);
    this.problems.set([]);
    this.fieldErrors.clear();
    this.form.markAllAsTouched();
    if (this.form.invalid || this.lines.length === 0) { focusFirstError(this.injector); return; }
    if (this.unitsNotReady()) { this.saveError.set(this.ui.UNIT_NOT_READY); return; }
    const request = this.toRequest();
    const current = this.sale();
    this.saving.set(true);
    if (current) {
      const update: Observable<DocumentoCapturado> = this.cotizaciones?.actualizar(current.id, current.version, request)
        ?? this.pedidos?.actualizar(current.id, current.version, request) ?? this.ventas.actualizar(current.id, current.version, request);
      update.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: sale => this.done(sale),
        error: (err: UiError) => this.fail(err),
      });
      return;
    }
    const serialized = JSON.stringify(request);
    if (serialized !== this.lastSubmitted) {
      this.idempotencyKey = crypto.randomUUID();
      this.lastSubmitted = serialized;
    }
    const create: Observable<DocumentoCapturado> = this.cotizaciones?.crear(request, this.idempotencyKey)
      ?? this.pedidos?.crear(request, this.idempotencyKey) ?? this.ventas.crear(request, this.idempotencyKey);
    create.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: sale => this.done(sale),
      error: (err: UiError) => this.fail(err),
    });
  }

  private done(sale: DocumentoCapturado): void {
    const notice = this.editing() ? this.texts.updated : this.texts.created;
    if (!this.confirmAfterSave) { this.open(sale, notice); return; }
    this.ventas.ejecutar(sale.id, 'confirmar', crypto.randomUUID()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: confirmed => this.open(confirmed, VENTAS_UI.DETAIL.DONE_CONFIRM),
      error: (err: UiError) => this.open(sale, notice, [0, 503, 504].includes(err.status)
        ? VENTAS_UI.DETAIL.CONFIRM_UNAVAILABLE
        : `${this.ui.CONFIRM_FAILED} ${serverDetail(err) || (err.userMessage ?? '')}`, readApiError(err).codigo === MARGIN_CODE,
        this.form.getRawValue().condicion === 'CREDITO' && isCreditBlock(err.status, serverDetail(err))),
    });
  }

  private open(sale: DocumentoCapturado, notice: string, warning?: string, margin?: boolean, credit?: boolean): void {
    this.saving.set(false);
    void this.router.navigate([this.home, sale.id], { state: { notice, warning, margin, credit } });
  }

  private fail(err: UiError): void {
    this.saving.set(false);
    const problems = (err.error as { datos?: ProblemaVenta[] } | undefined)?.datos;
    this.problems.set(Array.isArray(problems) ? problems : []);
    if (this.showFieldErrors(err)) return;
    const { codigo } = readApiError(err);
    const detail = codigo === 'VEN-SUC-005' ? this.place.NO_REGISTER : serverDetail(err);
    const field = ruleField(codigo);
    const shown = field === 'bodegaId' || (field === 'puntoVentaId' && this.showRegister());
    if (field && detail && shown) {
      this.fieldErrors.show({ error: { errores: [{ campo: field, mensaje: detail }] } });
      focusFirstError(this.injector);
    } else if (field && detail) {
      this.saveError.set(detail);
    } else if (err.status === 409) {
      this.saveError.set(`${this.ui.CONFLICT_HINT}${detail ? ` (${detail})` : ''}`);
    } else if (err.status === 403) {
      this.saveError.set(forbiddenText(err, detail || this.common.FORBIDDEN_HINT));
    } else if (codigo === OUT_OF_SCOPE_CODE) {
      this.saveError.set(this.place.OUT_OF_SCOPE);
    } else if (err.status === 404) {
      this.saveError.set(detail ? `${this.ui.CATALOG_HINT} (${detail})` : this.ui.CATALOG_HINT);
    } else {
      this.saveError.set(err.userMessage ?? this.ui.SAVE_ERROR);
    }
  }

  /** True when the response named a field of the form, so its error reads under it. */
  private showFieldErrors(err: UiError): boolean {
    const shown = [
      'clienteId', 'bodegaId', 'fecha', 'condicion', 'observaciones', 'cupon',
      ...(this.channels().length ? ['canal'] : []), ...(this.quote ? ['vigenteHasta'] : []),
      ...(this.showRegister() ? ['puntoVentaId'] : []),
      ...['productoId', 'cantidad', 'precioUnitario', 'descuento', 'descuentoPorcentaje'].map(name => `lineas.*.${name}`),
    ];
    const banner = showFieldErrors(this.fieldErrors, err, shown);
    if (banner === null) return false;
    this.saveError.set(banner);
    focusFirstError(this.injector);
    return true;
  }

  private toRequest(): CotizacionVentaRequest {
    const v = this.form.getRawValue();
    return {
      clienteId: v.clienteId!,
      bodegaId: v.bodegaId!,
      ...(v.puntoVentaId !== null ? { puntoVentaId: v.puntoVentaId } : {}),
      ...(v.canal !== null ? { canal: v.canal } : {}),
      tipoDocumento: v.tipoDocumento,
      fecha: toIsoDate(v.fecha!),
      observaciones: v.observaciones.trim() || null,
      ...(v.cupon.trim() ? { cupon: v.cupon.trim() } : {}),
      condicion: v.condicion,
      ...(this.offer && v.vigenteHasta ? { vigenteHasta: toIsoDate(v.vigenteHasta) } : {}),
      lineas: v.lineas.map(l => ({
        productoId: l.productoId!,
        ...optionBody(l),
        descripcion: l.descripcion,
        cantidad: l.cantidad!,
        precioUnitario: l.precioUnitario!,
        ...discountBody(l),
        ...(!this.offer && l.numeroLote !== null ? { numeroLote: l.numeroLote } : {}),
        ...(!this.offer && l.contenedorId !== null ? { contenedorId: l.contenedorId } : {}),
      })),
    };
  }

  private fill(sale: DocumentoCapturado): void {
    this.filling = true;
    this.lines.clear();
    for (const line of sale.lineas) {
      const form = this.addLine();
      this.useOption(form, { unidadId: line.unidadId, presentacionId: line.presentacionId });
      form.setValue({
        productoId: line.productoId,
        unidadId: line.presentacionId != null ? null : line.unidadId,
        presentacionId: line.presentacionId ?? null,
        descripcion: line.descripcion,
        cantidad: line.cantidad,
        precioUnitario: line.precioUnitario,
        tipoDescuento: line.tipoDescuento ?? 'MONTO',
        descuento: (line.tipoDescuento === 'PORCENTAJE' ? line.descuentoPorcentaje : line.descuento) ?? 0,
        numeroLote: line.numeroLote ?? null,
        contenedorId: line.contenedorId ?? null,
      });
      this.savedContainers.set(form, line.contenedorCodigo ?? null);
      form.controls.precioUnitario.markAsDirty();
    }
    this.form.patchValue({
      clienteId: sale.clienteId,
      bodegaId: sale.bodegaId,
      puntoVentaId: sale.puntoVenta?.id ?? null,
      canal: sale.canal ?? null,
      tipoDocumento: sale.tipoDocumento,
      fecha: fromIsoDate(sale.fecha),
      observaciones: sale.observaciones ?? '',
      cupon: sale.cupon ?? '',
      vigenteHasta: sale.vigenteHasta ? fromIsoDate(sale.vigenteHasta) : null,
      condicion: sale.condicion ?? 'CONTADO',
    });
    this.filling = false;
    this.savedRegister.set(sale.puntoVenta?.id ?? null);
    this.syncWarehouses();
    this.lines.controls.forEach(line => this.prepare(line));
  }

  private loadChannels(): void {
    this.lists.canales().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: channels => {
        this.channels.set(channels.filter(c => c.activo || c.codigo === this.form.controls.canal.value));
        const fallback = channels.find(c => c.predeterminado && c.activo);
        if (this.saleId === null && this.form.controls.canal.value === null && fallback) {
          this.form.controls.canal.setValue(fallback.codigo);
        }
      },
      // Without the list the server takes the default channel.
      error: () => undefined,
    });
  }

  protected loadRegisters(): void {
    this.registersFailed.set(false);
    this.registersLoading.set(true);
    // Inactive ones too, to name the register a saved draft still points to.
    this.scopeOptions.branches().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: branches => {
        this.branches.set(branches);
        this.registersLoading.set(false);
        const control = this.form.controls.puntoVentaId;
        const active = this.session.branchId();
        const working = active === null ? branches : branches.filter(branch => branch.id === active);
        if (this.saleId === null && control.value === null) { control.setValue(defaultRegister(working)); }
        this.syncWarehouses();
      },
      error: () => { this.registersFailed.set(true); this.registersLoading.set(false); },
    });
  }

  private chosenBranch(): Sucursal | undefined {
    const id = this.form.controls.puntoVentaId.value;
    return this.branches().find(branch => branch.puntosVenta.some(register => register.id === id));
  }

  // The branch of the register rules. Without one, a new sale follows the active branch and a saved one sees all.
  private branchFilter(): number | null | undefined {
    return this.chosenBranch()?.id ?? (this.saleId === null ? undefined : null);
  }

  private syncWarehouses(): void {
    if (this.branchFilter() !== this.warehouseBranch) { this.loadWarehouses(); }
  }

  protected loadWarehouses(): void {
    const branchId = this.branchFilter();
    this.warehouseBranch = branchId;
    this.warehouseRequest?.unsubscribe();
    this.warehousesFailed.set(false);
    this.warehousesLoading.set(true);
    this.warehouseRequest = this.scopeOptions.warehouses(branchId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.warehouses.set(list);
        this.warehousesLoading.set(false);
        const several = this.branches().filter(branch => branch.activa).length > 1;
        if (typeof branchId === 'number' && several) { this.dropForeignWarehouse(list); }
      },
      error: () => { this.warehousesFailed.set(true); this.warehousesLoading.set(false); },
    });
  }

  private dropForeignWarehouse(allowed: readonly BodegaResponse[]): void {
    const control = this.form.controls.bodegaId;
    if (control.value === null || allowed.some(warehouse => warehouse.id === control.value)) return;
    control.setValue(null);
    this.warehouseNotice.set(this.place.WAREHOUSE_CLEARED(this.chosenBranch()?.nombre ?? ''));
  }
}
