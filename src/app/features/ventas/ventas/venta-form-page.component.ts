import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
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
import { map, startWith } from 'rxjs';
import { SCAN_UI, TIPO_DOCUMENTO_LABELS, VENTAS_UI } from '@core/constants';
import { BodegaResponse, ProductoResponse, ScanFeedback, TipoDocumentoVenta, UnidadResponse, Venta, VentaRequest } from '@core/models';
import {
  BodegaService, ProductScanScopeFactory, ScanHandlerService, ProductoService, ScanScopeService, UnidadService, VentaService,
} from '@core/services';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { ScanScopeBarComponent } from '@shared/components/scan-scope-bar/scan-scope-bar.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { focusFieldAfterRender } from '@shared/utils/focus-field';
import { UiError, estimateTotals, fromIsoDate, roundQuantity, serverDetail, toIsoDate } from './venta-utils';

type LineForm = FormGroup<{
  productoId: FormControl<number | null>;
  unidadId: FormControl<number | null>;
  descripcion: FormControl<string | null>;
  cantidad: FormControl<number | null>;
  precioUnitario: FormControl<number | null>;
  descuento: FormControl<number | null>;
}>;

type SaleForm = FormGroup<{
  clienteId: FormControl<number | null>;
  bodegaId: FormControl<number | null>;
  tipoDocumento: FormControl<TipoDocumentoVenta>;
  fecha: FormControl<Date | null>;
  observaciones: FormControl<string>;
  lineas: FormArray<LineForm>;
}>;

const discountWithinAmount = (line: AbstractControl): ValidationErrors | null => {
  const { cantidad, precioUnitario, descuento } = (line as LineForm).getRawValue();
  return (descuento ?? 0) > roundQuantity((cantidad ?? 0) * (precioUnitario ?? 0)) ? { discount: true } : null;
};

const newLine = (): LineForm => new FormGroup({
  productoId: new FormControl<number | null>(null, Validators.required),
  unidadId: new FormControl<number | null>(null, Validators.required),
  descripcion: new FormControl<string | null>(null),
  cantidad: new FormControl<number | null>(null, [Validators.required, Validators.min(0.0001)]),
  precioUnitario: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
  descuento: new FormControl<number | null>(0, Validators.min(0)),
}, { validators: discountWithinAmount });

const uniqueProducts = (array: AbstractControl): ValidationErrors | null => {
  const ids = (array as FormArray<LineForm>).controls.map(c => c.controls.productoId.value).filter(id => id !== null);
  return new Set(ids).size === ids.length ? null : { duplicated: true };
};

@Component({
  selector: 'app-venta-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, ButtonModule, DatePickerModule, InputNumberModule, MessageModule, ProgressSpinnerModule,
    SelectModule, SelectButtonModule, TextareaModule, TooltipModule, CurrencyPipe, ProductoPickerComponent,
    TerceroPickerComponent, ScanScopeBarComponent, ScanInputDirective,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ editing() ? ui.EDIT_TITLE : ui.NEW_TITLE }}@if (sale()) { <span class="muted"> · {{ sale()!.numero }}</span> }</h1>
        <p>{{ ui.SUBTITLE }}</p>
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
      <form [formGroup]="form" (ngSubmit)="save()" class="stack" novalidate scanInput scanEditableOnly
        (scanned)="scanHandler.handle($event)">
        @if (saveError()) { <p-message severity="error" [text]="saveError()!" role="alert" /> }

        <section class="form-grid" [attr.aria-label]="ui.SECTION_HEADER">
          <div class="form-field">
            <label for="ve-cliente">{{ ui.CUSTOMER }}</label>
            <app-tercero-picker formControlName="clienteId" partyRole="CLIENTE" inputId="ve-cliente"
              [invalid]="showError('clienteId')" />
            @if (showError('clienteId')) { <small class="field-error">{{ common.REQUIRED }}</small> }
          </div>
          <div class="form-field">
            <label for="ve-bodega">{{ ui.WAREHOUSE }}</label>
            @if (warehousesFailed()) {
              <p-inputNumber inputId="ve-bodega" formControlName="bodegaId" [useGrouping]="false" [min]="1"
                [invalid]="showError('bodegaId')" [placeholder]="ui.WAREHOUSE_ID" />
              <small class="field-error" role="alert">{{ ui.WAREHOUSES_ERROR }}</small>
            } @else {
              <p-select inputId="ve-bodega" [options]="warehouses()" formControlName="bodegaId"
                optionLabel="nombre" optionValue="id" [placeholder]="ui.WAREHOUSE_PLACEHOLDER" appendTo="body"
                [loading]="warehousesLoading()" [invalid]="showError('bodegaId')" [style]="{ width: '100%' }" />
            }
            @if (showError('bodegaId')) { <small class="field-error">{{ common.REQUIRED }}</small> }
          </div>
          <div class="form-field">
            <span class="label" id="ve-tipo-label">{{ ui.DOCUMENT_TYPE }}</span>
            <p-selectButton [options]="documentOptions" formControlName="tipoDocumento" optionLabel="label"
              optionValue="value" [allowEmpty]="false" ariaLabelledBy="ve-tipo-label" />
            <small class="muted" id="ve-tipo-note">{{ documentNote() }}</small>
          </div>
          <div class="form-field">
            <label for="ve-fecha">{{ ui.DATE }}</label>
            <p-datepicker inputId="ve-fecha" formControlName="fecha" dateFormat="dd/mm/yy" [showIcon]="true"
              appendTo="body" [invalid]="showError('fecha')" [style]="{ width: '100%' }" />
            @if (showError('fecha')) { <small class="field-error">{{ common.REQUIRED }}</small> }
          </div>
          <div class="form-field wide">
            <label for="ve-notas">{{ ui.NOTES }}</label>
            <textarea id="ve-notas" pTextarea formControlName="observaciones" rows="2" maxlength="500"></textarea>
          </div>
        </section>

        <section aria-labelledby="ve-lines-title">
          <div class="section-head">
            <h2 id="ve-lines-title">{{ ui.SECTION_LINES }}</h2>
            <p-button [label]="ui.ADD_LINE" icon="pi pi-plus" severity="secondary" [outlined]="true" size="small"
              (onClick)="addLine()" />
          </div>

          <app-scan-scope-bar [message]="scanUi.SALE" />

          @if (submitted() && lines.hasError('duplicated')) {
            <p class="field-error" role="alert">{{ ui.LINES_DUPLICATED }}</p>
          }
          @if (lines.length === 0) {
            <p class="field-error" role="alert">{{ ui.LINES_REQUIRED }}</p>
          }
          @if (unitsFailed()) {
            <div class="units-error" role="alert">
              <span class="field-error">{{ ui.UNITS_ERROR }}</span>
              <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" size="small"
                (onClick)="loadUnits()" />
            </div>
          }

          <div formArrayName="lineas" class="lines">
            @for (line of lines.controls; track line; let i = $index) {
              <div class="line" [formGroupName]="i">
                <div class="form-field product">
                  <label [for]="'ve-prod-' + i">{{ ui.PRODUCT }}</label>
                  <app-producto-picker formControlName="productoId" [inputId]="'ve-prod-' + i"
                    [invalid]="lineInvalid(line, 'productoId')" />
                  @if (lineInvalid(line, 'productoId')) { <small class="field-error">{{ common.REQUIRED }}</small> }
                </div>
                <div class="form-field">
                  <label [for]="'ve-uni-' + i">{{ ui.UNIT }}</label>
                  <p-select [inputId]="'ve-uni-' + i" [options]="units()" formControlName="unidadId" optionLabel="nombre"
                    optionValue="id" [placeholder]="ui.UNIT_PLACEHOLDER" appendTo="body" [loading]="unitsLoading()"
                    [invalid]="lineInvalid(line, 'unidadId')" [style]="{ width: '100%' }" />
                  @if (lineInvalid(line, 'unidadId')) { <small class="field-error">{{ common.REQUIRED }}</small> }
                </div>
                <div class="form-field">
                  <label [for]="'ve-cant-' + i">{{ ui.QUANTITY }}</label>
                  <p-inputNumber [inputId]="'ve-cant-' + i" formControlName="cantidad" [min]="0" [maxFractionDigits]="4"
                    [invalid]="lineInvalid(line, 'cantidad')" [useGrouping]="false" />
                  @if (lineInvalid(line, 'cantidad')) { <small class="field-error">{{ ui.QUANTITY_POSITIVE }}</small> }
                </div>
                <div class="form-field">
                  <label [for]="'ve-precio-' + i">{{ priceLabel() }}</label>
                  <p-inputNumber [inputId]="'ve-precio-' + i" formControlName="precioUnitario" [min]="0"
                    mode="currency" currency="USD" locale="en-US" [maxFractionDigits]="6" [minFractionDigits]="2"
                    [invalid]="lineInvalid(line, 'precioUnitario')" />
                  @if (lineInvalid(line, 'precioUnitario')) { <small class="field-error">{{ ui.PRICE_NON_NEGATIVE }}</small> }
                </div>
                <div class="form-field">
                  <label [for]="'ve-desc-' + i">{{ ui.DISCOUNT }}</label>
                  <p-inputNumber [inputId]="'ve-desc-' + i" formControlName="descuento" [min]="0"
                    mode="currency" currency="USD" locale="en-US" [maxFractionDigits]="2" [minFractionDigits]="2"
                    [invalid]="(submitted() || line.touched) && (line.hasError('discount') || line.controls.descuento.invalid)" />
                  @if ((submitted() || line.touched) && (line.hasError('discount') || line.controls.descuento.invalid)) {
                    <small class="field-error">{{ ui.DISCOUNT_INVALID }}</small>
                  }
                </div>
                <div class="form-field subtotal">
                  <span class="label">{{ ui.AMOUNT }}</span>
                  <strong>{{ amounts()[i] | currency: 'USD' : 'symbol' : '1.2-2' }}</strong>
                </div>
                <p-button icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true"
                  [pTooltip]="ui.REMOVE_LINE" [ariaLabel]="ui.REMOVE_LINE + ' ' + (i + 1)" (onClick)="removeLine(i)" />
              </div>
            }
          </div>

          <aside class="preview" [attr.aria-label]="ui.PREVIEW_TITLE">
            <h3>{{ ui.PREVIEW_TITLE }}</h3>
            <dl>
              <div><dt>{{ ui.SUBTOTAL }}</dt><dd>{{ totals().subtotal | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
              <div><dt>{{ ui.VAT }}</dt><dd>{{ totals().iva | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
              <div class="grand"><dt>{{ ui.TOTAL }}</dt><dd>{{ totals().total | currency: 'USD' : 'symbol' : '1.2-2' }}</dd></div>
            </dl>
            <small class="muted">{{ ui.PREVIEW_NOTE }}</small>
          </aside>
        </section>

        @if (submitted() && form.invalid) { <p-message severity="warn" [text]="ui.INVALID_SUMMARY" role="alert" /> }

        <div class="actions">
          <p-button [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="back()" />
          <p-button type="submit" icon="pi pi-check" [label]="editing() ? common.SAVE : common.CREATE" [loading]="saving()" />
        </div>
      </form>
    }
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1.5rem; }
    .muted { color: var(--p-text-muted-color); font-weight: 400; }
    .wide { grid-column: 1 / -1; }
    .section-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem; }
    .section-head h2 { margin: 0; font-size: 1.15rem; }
    .lines { display: flex; flex-direction: column; gap: 0.75rem; container-type: inline-size; }
    .line {
      display: grid; gap: 0.75rem; align-items: start; padding: 0.75rem;
      border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius);
      grid-template-columns: 1fr;
    }
    .units-error { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin-bottom: 0.5rem; }
    .subtotal { justify-content: center; }
    .label { font-size: 0.875rem; color: var(--p-text-muted-color); }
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
    .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.5rem; }
    @container (min-width: 60rem) {
      .line {
        grid-template-columns: minmax(12rem, 3fr) minmax(7rem, 1.2fr) minmax(0, 1fr) minmax(0, 1.3fr) minmax(0, 1.2fr) minmax(0, 1fr) auto;
      }
      .subtotal { padding-top: 1.7rem; }
      .line > p-button { margin-top: 1.5rem; }
    }
  `,
})
export class VentaFormPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ventas = inject(VentaService);
  private readonly bodegas = inject(BodegaService);
  private readonly unidades = inject(UnidadService);
  private readonly productos = inject(ProductoService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly scanScopes = inject(ScanScopeService);
  private readonly scanFactory = inject(ProductScanScopeFactory);
  readonly scanHandler = inject(ScanHandlerService);

  readonly scanUi = SCAN_UI.SCOPE;
  readonly ui = VENTAS_UI.FORM;
  readonly common = VENTAS_UI.COMMON;
  readonly documentOptions = (Object.keys(TIPO_DOCUMENTO_LABELS) as TipoDocumentoVenta[])
    .map(value => ({ value, label: TIPO_DOCUMENTO_LABELS[value] }));

  readonly saleId = Number(this.route.snapshot.paramMap.get('id')) || null;
  readonly editing = signal(this.saleId !== null);
  readonly sale = signal<Venta | null>(null);
  readonly loading = signal(this.saleId !== null);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly submitted = signal(false);
  readonly warehouses = signal<BodegaResponse[]>([]);
  readonly warehousesLoading = signal(true);
  readonly warehousesFailed = signal(false);
  readonly units = signal<UnidadResponse[]>([]);
  readonly unitsLoading = signal(true);
  readonly unitsFailed = signal(false);

  readonly form: SaleForm = new FormGroup({
    clienteId: new FormControl<number | null>(null, Validators.required),
    bodegaId: new FormControl<number | null>(null, Validators.required),
    tipoDocumento: new FormControl<TipoDocumentoVenta>('01', { nonNullable: true }),
    fecha: new FormControl<Date | null>(new Date(), Validators.required),
    observaciones: new FormControl('', { nonNullable: true, validators: Validators.maxLength(500) }),
    lineas: new FormArray<LineForm>([], { validators: uniqueProducts }),
  });

  get lines(): FormArray<LineForm> { return this.form.controls.lineas; }

  private readonly value = toSignal(
    this.form.valueChanges.pipe(startWith(null), map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );
  readonly documentNote = computed(() => this.value().tipoDocumento === '01' ? this.ui.DOCUMENT_NOTE_01 : this.ui.DOCUMENT_NOTE_03);
  readonly priceLabel = computed(() => this.value().tipoDocumento === '01' ? this.ui.UNIT_PRICE_WITH_VAT : this.ui.UNIT_PRICE_NO_VAT);
  readonly amounts = computed(() => this.value().lineas.map(l =>
    Math.max(0, roundQuantity((l.cantidad ?? 0) * (l.precioUnitario ?? 0) - (l.descuento ?? 0)))));
  readonly totals = computed(() => estimateTotals(this.value().tipoDocumento, this.amounts()));

  // New key per unique body: the same key is only reused when retrying an identical submission.
  private idempotencyKey = crypto.randomUUID();
  private lastSubmitted = '';
  private filling = false;

  constructor() {
    this.scanScopes.bind(this.scanFactory.create(product => this.addScanned(product)), () => !this.loading() && !this.loadError());
    this.loadWarehouses();
    this.loadUnits();
    if (this.saleId !== null) { this.loadSale(); } else { this.addLine(); }
  }

  showError(name: 'clienteId' | 'bodegaId' | 'fecha'): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || this.submitted());
  }

  lineInvalid(line: LineForm, name: keyof LineForm['controls']): boolean {
    const control = line.controls[name];
    return control.invalid && (control.touched || this.submitted());
  }

  addLine(): void {
    const line = newLine();
    // The product's base unit is the sensible default; the user can still change it.
    line.controls.productoId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      if (id === null || this.filling) { return; }
      this.productos.obtenerPorId(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: product => {
          if (line.controls.productoId.value === id) { line.controls.unidadId.setValue(product.unidadBaseId); }
        },
        error: () => undefined,
      });
    });
    this.lines.push(line);
  }

  private addScanned(product: ProductoResponse): ScanFeedback {
    const existing = this.lines.controls.findIndex(line => line.controls.productoId.value === product.id);
    if (existing >= 0) {
      const quantity = (this.lines.at(existing).controls.cantidad.value ?? 0) + 1;
      this.lines.at(existing).controls.cantidad.setValue(quantity);
      focusFieldAfterRender(this.injector, `ve-cant-${existing}`);
      return { severity: 'success', text: SCAN_UI.SCOPE.INCREASED(product.sku, quantity) };
    }
    let index = this.lines.controls.findIndex(line => line.controls.productoId.value === null);
    if (index < 0) { this.addLine(); index = this.lines.length - 1; }
    const line = this.lines.at(index);
    this.filling = true;
    line.patchValue({ unidadId: product.unidadBaseId, productoId: product.id, cantidad: 1 });
    this.filling = false;
    focusFieldAfterRender(this.injector, `ve-cant-${index}`);
    return { severity: 'success', text: SCAN_UI.SCOPE.ADDED(product.sku) };
  }

  removeLine(index: number): void { this.lines.removeAt(index); }
  back(): void {
    void this.router.navigate(this.saleId !== null ? ['/ventas/ventas', this.saleId] : ['/ventas/ventas']);
  }

  loadSale(): void {
    if (this.saleId === null) { return; }
    this.loading.set(true);
    this.loadError.set(null);
    this.ventas.obtener(this.saleId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: sale => {
        if (sale.estado !== 'BORRADOR') {
          this.loadError.set(this.ui.NOT_EDITABLE);
          this.loading.set(false);
          return;
        }
        this.sale.set(sale);
        this.fill(sale);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.loadError.set(err.status === 404 ? VENTAS_UI.DETAIL.NOT_FOUND : err.userMessage ?? this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  save(): void {
    this.submitted.set(true);
    this.saveError.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid || this.lines.length === 0) { return; }
    const request = this.toRequest();
    const current = this.sale();
    this.saving.set(true);
    if (current) {
      this.ventas.actualizar(current.id, current.version, request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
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
    this.ventas.crear(request, this.idempotencyKey).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: sale => this.done(sale),
      error: (err: UiError) => this.fail(err),
    });
  }

  private done(sale: Venta): void {
    this.saving.set(false);
    void this.router.navigate(['/ventas/ventas', sale.id], {
      state: { notice: this.editing() ? this.ui.UPDATED : this.ui.CREATED },
    });
  }

  private fail(err: UiError): void {
    this.saving.set(false);
    const detail = serverDetail(err);
    if (err.status === 409) {
      this.saveError.set(`${this.ui.CONFLICT_HINT}${detail ? ` (${detail})` : ''}`);
    } else if (err.status === 403) {
      this.saveError.set(this.common.FORBIDDEN_HINT);
    } else if (err.status === 404) {
      this.saveError.set(detail ? `${this.ui.CATALOG_HINT} (${detail})` : this.ui.CATALOG_HINT);
    } else {
      this.saveError.set(err.userMessage ?? this.ui.SAVE_ERROR);
    }
  }

  private toRequest(): VentaRequest {
    const v = this.form.getRawValue();
    return {
      clienteId: v.clienteId!,
      bodegaId: v.bodegaId!,
      tipoDocumento: v.tipoDocumento,
      fecha: toIsoDate(v.fecha!),
      observaciones: v.observaciones.trim() || null,
      lineas: v.lineas.map(l => ({
        productoId: l.productoId!,
        unidadId: l.unidadId!,
        descripcion: l.descripcion,
        cantidad: l.cantidad!,
        precioUnitario: l.precioUnitario!,
        descuento: l.descuento ?? 0,
      })),
    };
  }

  private fill(sale: Venta): void {
    this.filling = true;
    this.lines.clear();
    for (const line of sale.lineas) {
      this.addLine();
      this.lines.at(-1).setValue({
        productoId: line.productoId,
        unidadId: line.unidadId,
        descripcion: line.descripcion,
        cantidad: line.cantidad,
        precioUnitario: line.precioUnitario,
        descuento: line.descuento ?? 0,
      });
    }
    this.form.patchValue({
      clienteId: sale.clienteId,
      bodegaId: sale.bodegaId,
      tipoDocumento: sale.tipoDocumento,
      fecha: fromIsoDate(sale.fecha),
      observaciones: sale.observaciones ?? '',
    });
    this.filling = false;
  }

  private loadWarehouses(): void {
    this.bodegas.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => { this.warehouses.set(list); this.warehousesLoading.set(false); },
      error: () => { this.warehousesFailed.set(true); this.warehousesLoading.set(false); },
    });
  }

  loadUnits(): void {
    this.unitsLoading.set(true);
    this.unitsFailed.set(false);
    this.unidades.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => { this.units.set(list); this.unitsLoading.set(false); },
      error: () => { this.unitsFailed.set(true); this.unitsLoading.set(false); },
    });
  }
}
