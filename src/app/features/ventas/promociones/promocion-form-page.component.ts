import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { MultiSelectModule } from 'primeng/multiselect';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { map, startWith } from 'rxjs';
import {
  DIAS_SEMANA, PROMOCIONES_UI, PROMOCION_TIPO_LABELS, TIPO_DOCUMENTO_LABELS, VENTAS_UI,
} from '@core/constants';
import { BodegaResponse, Promocion, SimulacionPromocion, TipoDocumentoVenta, TipoPromocion } from '@core/models';
import { PromocionService, ScopeOptionsService, VentaService, SessionService, VentaGestionService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { UiError, serverDetail } from '../ventas/venta-utils';
import { showFieldErrors } from '../field-errors';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { toPromocionRequest } from './promocion-utils';
import { warehouseOptions as toWarehouseOptions } from '@core/utils/warehouse-branch';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { businessNow } from '@core/utils/business-date';

const SHOWN_FIELDS = [
  'nombre', 'tipo', 'codigoCupon', 'descripcion', 'porcentaje', 'monto', 'minimoVenta', 'lleva', 'paga', 'precio', 'categoriaIds',
  'vigenteDesde', 'vigenteHasta', 'diasSemana', 'bodegaId', 'clienteId', 'tipoDocumento', 'prioridad', 'limiteUsos',
  'limiteUsosCliente', 'escalones.*.desde', 'escalones.*.porcentaje', 'combo.*.productoId', 'combo.*.cantidad', 'productoIds.*',
];
const SAMPLE_FIELDS = ['lineas.*.productoId', 'lineas.*.cantidad', 'lineas.*.precioUnitario'];

const product = (id: number | null = null) => new FormControl<number | null>(id);
const component = (productoId: number | null = null, cantidad: number | null = 1) => new FormGroup({
  productoId: new FormControl<number | null>(productoId),
  cantidad: new FormControl<number | null>(cantidad),
});
const tier = (desde: number | null = null, porcentaje: number | null = null) => new FormGroup({
  desde: new FormControl<number | null>(desde),
  porcentaje: new FormControl<number | null>(porcentaje),
});
const sample = (productoId: number | null = null, cantidad: number | null = 1) => new FormGroup({
  productoId: new FormControl<number | null>(productoId),
  cantidad: new FormControl<number | null>(cantidad),
  precio: new FormControl<number | null>(null),
});

@Component({
  selector: 'app-promocion-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, ButtonModule, CheckboxModule, DatePickerModule, FechaInicialDirective, InputNumberModule, InputTextModule,
    MessageModule, MultiSelectModule, ProgressSpinnerModule, SelectModule, TextareaModule, CurrencyPipe,
    FormFieldComponent, FormSectionComponent, ProductoLabelComponent, ProductoPickerComponent, TerceroPickerComponent,
    RequiereDeshabilitarDirective,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ id ? ui.EDIT_TITLE : ui.NEW_TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" (onClick)="back()" />
    </div>

    @if (loading()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    } @else if (loadError()) {
      <div role="alert" class="stack">
        <p-message severity="error" [text]="loadError()!" />
        <div><p-button [label]="retry" icon="pi pi-refresh" severity="secondary" (onClick)="load()" /></div>
      </div>
    } @else {
      <form [formGroup]="form" (ngSubmit)="save()" class="form" novalidate>
        @if (saveError()) { <p-message severity="error" [text]="saveError()!" role="alert" /> }

        <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTION_RULE">
          <div class="form-grid form-grid--3">
            <app-form-field [label]="ui.NAME" for="pm-nombre" [control]="form.controls.nombre" [error]="fields.of('nombre')">
              <input pInputText id="pm-nombre" formControlName="nombre" maxlength="120" />
            </app-form-field>
            <app-form-field [label]="ui.TYPE" for="pm-tipo" [control]="form.controls.tipo" [error]="fields.of('tipo')">
              <p-select inputId="pm-tipo" formControlName="tipo" [options]="types" optionLabel="label" optionValue="value" appendTo="body" />
            </app-form-field>
            <app-form-field [label]="ui.COUPON" for="pm-cupon" [control]="form.controls.codigoCupon" [error]="fields.of('codigoCupon')" [hint]="ui.COUPON_HINT">
              <input pInputText id="pm-cupon" formControlName="codigoCupon" maxlength="30" autocomplete="off" />
            </app-form-field>
            <app-form-field class="span-full" [label]="ui.DESCRIPTION" for="pm-desc" [control]="form.controls.descripcion" [error]="fields.of('descripcion')">
              <textarea id="pm-desc" pTextarea formControlName="descripcion" rows="2" maxlength="500"></textarea>
            </app-form-field>
          </div>

          @switch (type()) {
            @case ('PORCENTAJE') {
              <div class="form-grid form-grid--3">
                <app-form-field [label]="ui.PERCENT" for="pm-porcentaje" [control]="form.controls.porcentaje" [error]="fields.of('porcentaje')">
                  <p-inputNumber inputId="pm-porcentaje" formControlName="porcentaje" [min]="0" [max]="100" [maxFractionDigits]="2" suffix=" %" />
                </app-form-field>
              </div>
            }
            @case ('MONTO') {
              <div class="form-grid form-grid--3">
                <app-form-field [label]="ui.AMOUNT_UNIT" for="pm-monto" [control]="form.controls.monto" [error]="fields.of('monto')">
                  <p-inputNumber inputId="pm-monto" formControlName="monto" mode="currency" currency="USD" locale="en-US" [min]="0" [maxFractionDigits]="6" />
                </app-form-field>
              </div>
            }
            @case ('TOTAL_VENTA') {
              <div class="form-grid form-grid--3">
                <app-form-field [label]="ui.PERCENT" for="pm-porcentaje" [control]="form.controls.porcentaje" [error]="fields.of('porcentaje')" [hint]="ui.TOTAL_HINT">
                  <p-inputNumber inputId="pm-porcentaje" formControlName="porcentaje" [min]="0" [max]="100" [maxFractionDigits]="2" suffix=" %" />
                </app-form-field>
                <app-form-field [label]="ui.AMOUNT_TOTAL" for="pm-monto" [control]="form.controls.monto" [error]="fields.of('monto')">
                  <p-inputNumber inputId="pm-monto" formControlName="monto" mode="currency" currency="USD" locale="en-US" [min]="0" />
                </app-form-field>
                <app-form-field [label]="ui.MINIMUM" for="pm-minimo" [control]="form.controls.minimoVenta" [error]="fields.of('minimoVenta')">
                  <p-inputNumber inputId="pm-minimo" formControlName="minimoVenta" mode="currency" currency="USD" locale="en-US" [min]="0" />
                </app-form-field>
              </div>
            }
            @case ('NXM') {
              <div class="form-grid form-grid--3">
                <app-form-field [label]="ui.TAKE" for="pm-lleva" [control]="form.controls.lleva" [error]="fields.of('lleva')">
                  <p-inputNumber inputId="pm-lleva" formControlName="lleva" [min]="2" [maxFractionDigits]="0" />
                </app-form-field>
                <app-form-field [label]="ui.PAY" for="pm-paga" [control]="form.controls.paga" [error]="fields.of('paga')">
                  <p-inputNumber inputId="pm-paga" formControlName="paga" [min]="1" [maxFractionDigits]="0" />
                </app-form-field>
              </div>
            }
            @case ('ESCALONADA') {
              <fieldset formArrayName="escalones" class="rows">
                <legend>{{ ui.TIERS }}</legend>
                @for (row of form.controls.escalones.controls; track row; let i = $index) {
                  <div class="row" [formGroupName]="i">
                    <app-form-field [label]="ui.FROM_QUANTITY" [for]="'pm-desde-' + i" [control]="row.controls.desde"
                      [error]="fields.of('escalones.' + i + '.desde')">
                      <p-inputNumber [inputId]="'pm-desde-' + i" formControlName="desde" [min]="0" [maxFractionDigits]="4" />
                    </app-form-field>
                    <app-form-field [label]="ui.PERCENT" [for]="'pm-pct-' + i" [control]="row.controls.porcentaje"
                      [error]="fields.of('escalones.' + i + '.porcentaje')">
                      <p-inputNumber [inputId]="'pm-pct-' + i" formControlName="porcentaje" [min]="0" [max]="100" [maxFractionDigits]="2" suffix=" %" />
                    </app-form-field>
                    <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [ariaLabel]="ui.REMOVE" (onClick)="form.controls.escalones.removeAt(i)" />
                  </div>
                }
                <div><p-button type="button" [label]="ui.ADD_TIER" icon="pi pi-plus" severity="secondary" [outlined]="true" size="small" (onClick)="addTier()" /></div>
              </fieldset>
            }
            @case ('COMBO') {
              <fieldset formArrayName="combo" class="rows">
                <legend>{{ ui.COMBO }}</legend>
                <small class="muted">{{ ui.COMBO_HINT }}</small>
                @for (row of form.controls.combo.controls; track row; let i = $index) {
                  <div class="row" [formGroupName]="i">
                    <app-form-field class="grow" [label]="ui.PRODUCT" [for]="'pm-combo-' + i" [control]="row.controls.productoId"
                      [error]="fields.of('combo.' + i + '.productoId')">
                      <app-producto-picker formControlName="productoId" [inputId]="'pm-combo-' + i" />
                    </app-form-field>
                    <app-form-field [label]="ui.QUANTITY" [for]="'pm-cant-' + i" [control]="row.controls.cantidad"
                      [error]="fields.of('combo.' + i + '.cantidad')">
                      <p-inputNumber [inputId]="'pm-cant-' + i" formControlName="cantidad" [min]="0" [maxFractionDigits]="4" />
                    </app-form-field>
                    <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [ariaLabel]="ui.REMOVE" (onClick)="form.controls.combo.removeAt(i)" />
                  </div>
                }
                <div><p-button type="button" [label]="ui.ADD_PRODUCT" icon="pi pi-plus" severity="secondary" [outlined]="true" size="small" (onClick)="addComponent()" /></div>
              </fieldset>
              <div class="form-grid form-grid--3">
                <app-form-field [label]="ui.COMBO_PRICE" for="pm-precio" [control]="form.controls.precio" [error]="fields.of('precio')">
                  <p-inputNumber inputId="pm-precio" formControlName="precio" mode="currency" currency="USD" locale="en-US" [min]="0" [maxFractionDigits]="6" />
                </app-form-field>
              </div>
            }
          }

          @if (type() === 'MONTO' || type() === 'COMBO' || type() === 'TOTAL_VENTA') {
            <div class="form-check">
              <p-checkbox inputId="pm-iva" formControlName="incluyeIva" [binary]="true" />
              <label for="pm-iva">{{ ui.INCLUDES_VAT }}</label>
            </div>
          }

          @if (type() !== 'COMBO') {
            <app-form-field [label]="ui.CATEGORIES" for="pm-categorias" [control]="form.controls.categorias" [error]="fields.of('categoriaIds')"
              [hint]="canSeeCategories() ? ui.CATEGORIES_HINT : ui.CATEGORIES_UNAVAILABLE">
              <p-multiSelect inputId="pm-categorias" formControlName="categorias" [options]="categories()" optionLabel="label" optionValue="id"
                [filter]="true" appendTo="body" />
            </app-form-field>
            <fieldset formArrayName="productos" class="rows">
              <legend>{{ ui.PRODUCTS }}</legend>
              <small class="muted">{{ ui.PRODUCTS_HINT }}</small>
              @for (row of form.controls.productos.controls; track row; let i = $index) {
                <div class="row">
                  <app-form-field class="grow" [label]="ui.PRODUCT + ' ' + (i + 1)" [for]="'pm-prod-' + i" [control]="row"
                    [error]="fields.of('productoIds.' + i)">
                    <app-producto-picker [formControlName]="i" [inputId]="'pm-prod-' + i" />
                  </app-form-field>
                  <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [ariaLabel]="ui.REMOVE" (onClick)="form.controls.productos.removeAt(i)" />
                </div>
              }
              <div><p-button type="button" [label]="ui.ADD_PRODUCT" icon="pi pi-plus" severity="secondary" [outlined]="true" size="small" (onClick)="addProduct()" /></div>
            </fieldset>
          }
        </app-form-section>

        <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTION_WHEN">
          <div class="form-grid form-grid--3">
            <app-form-field [label]="ui.VALID_FROM" for="pm-inicio" [control]="form.controls.vigenteDesde" [error]="fields.of('vigenteDesde')">
              <p-datepicker appFechaInicial inputId="pm-inicio" formControlName="vigenteDesde" dateFormat="dd/mm/yy" [showTime]="true" [showIcon]="true" appendTo="body" />
            </app-form-field>
            <app-form-field [label]="ui.VALID_TO" for="pm-fin" [control]="form.controls.vigenteHasta" [error]="fields.of('vigenteHasta')">
              <p-datepicker appFechaInicial inputId="pm-fin" formControlName="vigenteHasta" dateFormat="dd/mm/yy" [showTime]="true" [showIcon]="true" [showClear]="true" appendTo="body" />
            </app-form-field>
            <app-form-field [label]="ui.DAYS" for="pm-dias" [control]="form.controls.diasSemana" [error]="fields.of('diasSemana')">
              <p-multiSelect inputId="pm-dias" formControlName="diasSemana" [options]="days" optionLabel="label" optionValue="value" [placeholder]="ui.DAYS_ALL" appendTo="body" />
            </app-form-field>
            <app-form-field [label]="ui.WAREHOUSE" for="pm-bodega" [control]="form.controls.bodegaId" [error]="fields.of('bodegaId')">
              <p-select inputId="pm-bodega" formControlName="bodegaId" [options]="warehouseOptions()" optionLabel="label" optionValue="id" [filter]="true" filterBy="label" [showClear]="true" [placeholder]="ui.WAREHOUSE_ALL" appendTo="body" />
            </app-form-field>
            <app-form-field [label]="ui.CUSTOMER" for="pm-cliente" [control]="form.controls.clienteId" [error]="fields.of('clienteId')">
              <app-tercero-picker formControlName="clienteId" partyRole="CLIENTE" inputId="pm-cliente" />
            </app-form-field>
            <app-form-field [label]="ui.DOCUMENT" for="pm-documento" [control]="form.controls.tipoDocumento" [error]="fields.of('tipoDocumento')">
              <p-select inputId="pm-documento" formControlName="tipoDocumento" [options]="documents" optionLabel="label" optionValue="value" [showClear]="true" [placeholder]="ui.DOCUMENT_ALL" appendTo="body" />
            </app-form-field>
            <app-form-field [label]="ui.PRIORITY" for="pm-prioridad" [control]="form.controls.prioridad" [error]="fields.of('prioridad')" [hint]="ui.PRIORITY_HINT">
              <p-inputNumber inputId="pm-prioridad" formControlName="prioridad" [min]="0" [max]="1000" [maxFractionDigits]="0" />
            </app-form-field>
            <app-form-field [label]="ui.LIMIT_TOTAL" for="pm-limite" [control]="form.controls.limiteUsos" [error]="fields.of('limiteUsos')">
              <p-inputNumber inputId="pm-limite" formControlName="limiteUsos" [min]="1" [maxFractionDigits]="0" />
            </app-form-field>
            <app-form-field [label]="ui.LIMIT_CUSTOMER" for="pm-limite-cliente" [control]="form.controls.limiteUsosCliente" [error]="fields.of('limiteUsosCliente')">
              <p-inputNumber inputId="pm-limite-cliente" formControlName="limiteUsosCliente" [min]="1" [maxFractionDigits]="0" />
            </app-form-field>
          </div>
          <div class="form-check">
            <p-checkbox inputId="pm-acumulable" formControlName="acumulable" [binary]="true" />
            <label for="pm-acumulable">{{ ui.STACKABLE }}</label>
          </div>
          <div class="form-check">
            <p-checkbox inputId="pm-activa" formControlName="activa" [binary]="true" />
            <label for="pm-activa">{{ ui.ACTIVE }}</label>
          </div>
        </app-form-section>

        <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTION_PREVIEW" [description]="ui.PREVIEW_HINT">
          <div [formGroup]="preview">
            <app-form-field class="doc" [label]="ui.PREVIEW_DOCUMENT" for="pm-ejemplo-doc">
              <p-select inputId="pm-ejemplo-doc" formControlName="tipoDocumento" [options]="documents" optionLabel="label" optionValue="value" appendTo="body" />
            </app-form-field>
            <div formArrayName="lineas" class="rows">
              @for (row of samples.controls; track row; let i = $index) {
                <div class="row" [formGroupName]="i">
                  <app-form-field class="grow" [label]="ui.PRODUCT" [for]="'pm-ej-' + i" [error]="sampleFields.of('lineas.' + i + '.productoId')">
                    <app-producto-picker formControlName="productoId" [inputId]="'pm-ej-' + i" />
                  </app-form-field>
                  <app-form-field [label]="ui.QUANTITY" [for]="'pm-ejc-' + i" [error]="sampleFields.of('lineas.' + i + '.cantidad')">
                    <p-inputNumber [inputId]="'pm-ejc-' + i" formControlName="cantidad" [min]="0" [maxFractionDigits]="4" />
                  </app-form-field>
                  <app-form-field [label]="ui.PREVIEW_PRICE" [for]="'pm-ejp-' + i" [error]="sampleFields.of('lineas.' + i + '.precioUnitario')">
                    <p-inputNumber [inputId]="'pm-ejp-' + i" formControlName="precio" mode="currency" currency="USD" locale="en-US" [min]="0" [maxFractionDigits]="6" />
                  </app-form-field>
                  <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [ariaLabel]="ui.REMOVE" (onClick)="samples.removeAt(i)" />
                </div>
              }
            </div>
          </div>
          <div class="preview-actions">
            <p-button type="button" [label]="ui.PREVIEW_ADD" icon="pi pi-plus" severity="secondary" [outlined]="true" size="small" (onClick)="addSample()" />
            <p-button type="button" [label]="ui.PREVIEW_USE" icon="pi pi-copy" severity="secondary" [outlined]="true" size="small" (onClick)="useRuleProducts()" />
            <p-button appRequiereDeshabilitar="ventas.promocion.gestionar" type="button" [label]="ui.PREVIEW_RUN" icon="pi pi-calculator" size="small" [loading]="simulating()" (onClick)="simulate()" />
          </div>
          @if (previewError()) { <p-message severity="warn" [text]="previewError()!" role="alert" /> }
          @if (result(); as r) {
            <div class="result" role="status">
              <ul>
                @for (line of r.lineas; track line.productoId; let i = $index) {
                  <li>
                    {{ i + 1 }}. <app-producto-label [id]="line.productoId" />: {{ line.cantidad }} × {{ line.precioUnitario | currency: 'USD' : 'symbol' : '1.2-6' }}:
                    {{ ui.SAVINGS }} {{ line.descuentoPromocion ?? 0 | currency: 'USD' : 'symbol' : '1.2-2' }},
                    {{ line.importe | currency: 'USD' : 'symbol' : '1.2-2' }}
                  </li>
                }
              </ul>
              <strong>{{ ui.SAVINGS }}: {{ r.ahorro | currency: 'USD' : 'symbol' : '1.2-2' }} · {{ ui.TOTAL }}: {{ r.total | currency: 'USD' : 'symbol' : '1.2-2' }}</strong>
              @if (r.ahorro === 0) { <p class="muted">{{ ui.PREVIEW_NO_EFFECT }}</p> }
            </div>
          }
        </app-form-section>

        <div class="form-actions form-actions--sticky">
          <p-button [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="back()" />
          <p-button appRequiereDeshabilitar="ventas.promocion.gestionar" type="submit" icon="pi pi-save" [label]="ui.SAVE" [loading]="saving()" />
        </div>
      </form>
    }
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1.5rem; }
    .muted { color: var(--p-text-muted-color); }
    fieldset.rows { border: 0; padding: 0; margin: 1rem 0 0; }
    .rows { display: flex; flex-direction: column; gap: 0.5rem; }
    .rows legend { font-weight: 600; margin-bottom: 0.35rem; }
    .row { display: flex; flex-wrap: wrap; align-items: end; gap: 0.75rem; }
    .grow { flex: 1 1 16rem; }
    .doc { max-width: 18rem; margin-bottom: 0.75rem; }
    .preview-actions { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 0.75rem 0; }
    .result ul { margin: 0 0 0.5rem; padding-left: 0; list-style: none; }
  `,
})
export class PromocionFormPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly gestion = inject(VentaGestionService);
  private readonly session = inject(SessionService);
  private readonly promociones = inject(PromocionService);
  private readonly ventas = inject(VentaService);
  private readonly scopeOptions = inject(ScopeOptionsService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);

  readonly ui = PROMOCIONES_UI.FORM;
  readonly retry = VENTAS_UI.COMMON.RETRY;
  readonly days = DIAS_SEMANA;
  readonly types = (Object.keys(PROMOCION_TIPO_LABELS) as TipoPromocion[])
    .map(value => ({ value, label: PROMOCION_TIPO_LABELS[value] }));
  readonly documents = (Object.keys(TIPO_DOCUMENTO_LABELS) as TipoDocumentoVenta[])
    .map(value => ({ value, label: TIPO_DOCUMENTO_LABELS[value] }));

  readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id')) || null;
  readonly loading = signal(this.id !== null);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly simulating = signal(false);
  readonly result = signal<SimulacionPromocion | null>(null);
  readonly previewError = signal<string | null>(null);
  readonly warehouses = signal<BodegaResponse[]>([]);
  readonly warehouseOptions = computed(() => toWarehouseOptions(this.warehouses()));

  readonly form = new FormGroup({
    nombre: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(120)] }),
    descripcion: new FormControl('', { nonNullable: true }),
    tipo: new FormControl<TipoPromocion>('PORCENTAJE', { nonNullable: true }),
    codigoCupon: new FormControl('', { nonNullable: true, validators: Validators.pattern(/^\s*[A-Za-z0-9_-]{3,30}\s*$/) }),
    vigenteDesde: new FormControl<Date | null>(new Date(businessNow().setHours(0, 0, 0, 0)), Validators.required),
    vigenteHasta: new FormControl<Date | null>(null),
    diasSemana: new FormControl<number[]>([], { nonNullable: true }),
    bodegaId: new FormControl<number | null>(null),
    clienteId: new FormControl<number | null>(null),
    tipoDocumento: new FormControl<TipoDocumentoVenta | null>(null),
    prioridad: new FormControl<number | null>(0),
    acumulable: new FormControl(false, { nonNullable: true }),
    limiteUsos: new FormControl<number | null>(null),
    limiteUsosCliente: new FormControl<number | null>(null),
    activa: new FormControl(true, { nonNullable: true }),
    categorias: new FormControl<number[]>([], { nonNullable: true }),
    productos: new FormArray<FormControl<number | null>>([]),
    porcentaje: new FormControl<number | null>(null),
    monto: new FormControl<number | null>(null),
    escalones: new FormArray([tier()]),
    lleva: new FormControl<number | null>(3),
    paga: new FormControl<number | null>(2),
    precio: new FormControl<number | null>(null),
    combo: new FormArray([component()]),
    minimoVenta: new FormControl<number | null>(null),
    incluyeIva: new FormControl(true, { nonNullable: true }),
  });

  readonly preview = new FormGroup({
    tipoDocumento: new FormControl<TipoDocumentoVenta>('01', { nonNullable: true }),
    lineas: new FormArray([sample()]),
  });
  get samples() { return this.preview.controls.lineas; }

  readonly fields = serverFieldErrors([this.form]);
  readonly sampleFields = serverFieldErrors([this.preview]);

  private readonly selected = toSignal(
    this.form.controls.tipo.valueChanges.pipe(startWith(null), map(() => this.form.controls.tipo.value)),
    { initialValue: this.form.controls.tipo.value },
  );
  readonly type = computed(() => this.selected());

  readonly categories = signal<{ id: number; label: string }[]>([]);
  readonly canSeeCategories = computed(() => this.session.can('catalogo.categoria.consultar'));

  private current: Promocion | null = null;
  private idempotencyKey = crypto.randomUUID();
  private lastSubmitted = '';

  constructor() {
    this.scopeOptions.warehouses(null).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.warehouses.set(list),
      error: () => undefined,
    });
    this.watchSample(this.samples.at(0));
    if (this.canSeeCategories()) {
      this.gestion.categorias().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: list => this.categories.set(list.map(c => ({ id: c.id, label: c.ruta || c.nombre }))),
        error: () => undefined,
      });
    }
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.result.set(null));
    this.preview.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.result.set(null));
    if (this.id !== null) { this.load(); }
  }

  back(): void { void this.router.navigate(['/ventas/promociones']); }
  addProduct(): void { this.form.controls.productos.push(product()); }
  addTier(): void { this.form.controls.escalones.push(tier()); }
  addComponent(): void { this.form.controls.combo.push(component()); }

  addSample(productId: number | null = null, quantity: number | null = 1): void {
    const line = sample(null, quantity);
    this.watchSample(line);
    this.samples.push(line);
    if (productId !== null) { line.controls.productoId.setValue(productId); }
  }

  useRuleProducts(): void {
    const v = this.form.getRawValue();
    const rows = v.tipo === 'COMBO'
      ? v.combo.map(c => ({ id: c.productoId ?? null, quantity: c.cantidad ?? 1 }))
      : v.productos.map(id => ({ id, quantity: v.tipo === 'NXM' ? v.lleva ?? 1 : v.escalones[0]?.desde ?? 1 }));
    const valid = rows.filter(r => r.id !== null);
    if (!valid.length) return;
    this.samples.clear();
    valid.forEach(r => this.addSample(r.id, r.quantity));
  }

  simulate(): void {
    this.previewError.set(null);
    this.fields.clear();
    this.sampleFields.clear();
    this.result.set(null);
    const lines = this.samples.getRawValue()
      .filter(l => l.productoId !== null && !!l.cantidad && l.precio !== null)
      .map(l => ({ productoId: l.productoId!, cantidad: l.cantidad!, precioUnitario: l.precio!, descuento: 0 }));
    const value = this.form.getRawValue();
    if (!lines.length || !value.vigenteDesde) {
      this.previewError.set(this.ui.PREVIEW_INCOMPLETE);
      return;
    }
    const request = toPromocionRequest(value);
    this.simulating.set(true);
    this.promociones.simular({
      promocion: { ...request, nombre: request.nombre || this.ui.NEW_TITLE },
      tipoDocumento: this.preview.controls.tipoDocumento.value,
      lineas: lines,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.simulating.set(false); this.result.set(result); },
      error: (err: UiError) => {
        this.simulating.set(false);
        const rule = showFieldErrors(this.fields, err, SHOWN_FIELDS, /^(promocion\.)?(parametros\.)?/);
        const sample = showFieldErrors(this.sampleFields, err, SAMPLE_FIELDS);
        this.previewError.set(rule ?? sample ?? (serverDetail(err) || (err.userMessage ?? this.ui.PREVIEW_ERROR)));
        if (rule || sample) focusFirstError(this.injector);
      },
    });
  }

  load(): void {
    if (this.id === null) return;
    this.loading.set(true);
    this.loadError.set(null);
    this.promociones.obtener(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: promotion => { this.fill(promotion); this.loading.set(false); },
      error: (err: UiError) => {
        this.loadError.set(serverDetail(err) || (err.userMessage ?? this.ui.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }

  save(): void {
    if (this.saving()) return;
    this.saveError.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.saveError.set(this.ui.INVALID);
      focusFirstError(this.injector);
      return;
    }
    const request = toPromocionRequest(this.form.getRawValue());
    const body = JSON.stringify(request);
    if (body !== this.lastSubmitted) {
      this.idempotencyKey = crypto.randomUUID();
      this.lastSubmitted = body;
    }
    this.fields.clear();
    const call = this.current
      ? this.promociones.actualizar(this.current.id, this.current.version, request)
      : this.promociones.crear(request, this.idempotencyKey);
    this.saving.set(true);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => { this.saving.set(false); this.back(); },
      error: (err: UiError) => {
        this.saving.set(false);
        const banner = showFieldErrors(this.fields, err, SHOWN_FIELDS, /^parametros\./);
        this.saveError.set(banner ?? (serverDetail(err) || (err.userMessage ?? this.ui.SAVE_ERROR)));
        if (banner) focusFirstError(this.injector);
      },
    });
  }

  private watchSample(line: ReturnType<typeof sample>): void {
    line.controls.productoId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(productId => {
      if (productId === null) return;
      this.ventas.preparacion({ productoId: productId, tipoDocumento: this.preview.controls.tipoDocumento.value })
        .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: data => { if (data.precioSugerido !== null) { line.controls.precio.setValue(data.precioSugerido); } },
          error: () => undefined,
        });
    });
  }

  private fill(p: Promocion): void {
    this.current = p;
    const params = p.parametros;
    const { productos, escalones, combo } = this.form.controls;
    productos.clear();
    (params.productoIds ?? []).forEach(id => productos.push(product(id)));
    escalones.clear();
    (params.escalones ?? []).forEach(e => escalones.push(tier(e.desde, e.porcentaje)));
    combo.clear();
    (params.combo ?? []).forEach(c => combo.push(component(c.productoId, c.cantidad)));
    this.form.patchValue({
      nombre: p.nombre, descripcion: p.descripcion ?? '', tipo: p.tipo, codigoCupon: p.codigoCupon ?? '',
      vigenteDesde: new Date(p.vigenteDesde), vigenteHasta: p.vigenteHasta ? new Date(p.vigenteHasta) : null,
      diasSemana: p.diasSemana?.length === 7 ? [] : p.diasSemana ?? [], bodegaId: p.bodegaId, clienteId: p.clienteId, tipoDocumento: p.tipoDocumento,
      prioridad: p.prioridad, acumulable: p.acumulable, limiteUsos: p.limiteUsos,
      limiteUsosCliente: p.limiteUsosCliente, activa: p.activa, porcentaje: params.porcentaje ?? null,
      monto: params.monto ?? null, lleva: params.lleva ?? 3, paga: params.paga ?? 2, precio: params.precio ?? null,
      categorias: params.categoriaIds ?? [],
      minimoVenta: params.minimoVenta ?? null, incluyeIva: params.incluyeIva ?? true,
    });
  }
}
