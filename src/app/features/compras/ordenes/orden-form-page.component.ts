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
import { TextareaModule } from 'primeng/textarea';
import { TooltipModule } from 'primeng/tooltip';
import { map, startWith } from 'rxjs';
import { COMPRAS_UI, SCAN_UI } from '@core/constants';
import { BodegaResponse, OrdenCompra, OrdenCompraRequest, ProductoResponse, ScanFeedback } from '@core/models';
import { BodegaService, OrdenCompraService, ProductScanScopeFactory, ScanHandlerService, ScanScopeService } from '@core/services';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { ScanScopeBarComponent } from '@shared/components/scan-scope-bar/scan-scope-bar.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { ScanInputDirective } from '@shared/directives/scan-input.directive';
import { focusFieldAfterRender } from '@shared/utils/focus-field';
import { UiError, fromIsoDate, roundQuantity, serverDetail, toIsoDate } from './orden-utils';

type LineForm = FormGroup<{
  productoId: FormControl<number | null>;
  cantidad: FormControl<number | null>;
  precioUnitario: FormControl<number | null>;
}>;

type OrderForm = FormGroup<{
  proveedorId: FormControl<number | null>;
  bodegaDestinoId: FormControl<number | null>;
  fechaEmision: FormControl<Date | null>;
  fechaEntregaEsperada: FormControl<Date | null>;
  observaciones: FormControl<string>;
  lineas: FormArray<LineForm>;
}>;

const newLine = (): LineForm => new FormGroup({
  productoId: new FormControl<number | null>(null, Validators.required),
  cantidad: new FormControl<number | null>(null, [Validators.required, Validators.min(0.0001)]),
  precioUnitario: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
});

const uniqueProducts = (array: AbstractControl): ValidationErrors | null => {
  const ids = (array as FormArray<LineForm>).controls.map(c => c.controls.productoId.value).filter(id => id !== null);
  return new Set(ids).size === ids.length ? null : { duplicated: true };
};

const datesInOrder = (group: AbstractControl): ValidationErrors | null => {
  const issue = group.get('fechaEmision')?.value as Date | null;
  const expected = group.get('fechaEntregaEsperada')?.value as Date | null;
  return issue && expected && expected < issue ? { dateOrder: true } : null;
};

@Component({
  selector: 'app-orden-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, ButtonModule, DatePickerModule, InputNumberModule, MessageModule, ProgressSpinnerModule,
    SelectModule, TextareaModule, TooltipModule, CurrencyPipe, ProductoPickerComponent, TerceroPickerComponent,
    ScanScopeBarComponent, ScanInputDirective,
  ],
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
      <form [formGroup]="form" (ngSubmit)="save()" class="stack" novalidate scanInput scanEditableOnly
        (scanned)="scanHandler.handle($event)">
        @if (saveError()) { <p-message severity="error" [text]="saveError()!" role="alert" /> }

        <section class="form-grid" [attr.aria-label]="ui.SECTION_HEADER">
          <div class="form-field">
            <label for="oc-proveedor">{{ ui.SUPPLIER }}</label>
            <app-tercero-picker formControlName="proveedorId" partyRole="PROVEEDOR" inputId="oc-proveedor"
              [invalid]="showError('proveedorId')" />
            @if (showError('proveedorId')) { <small class="field-error">{{ common.REQUIRED }}</small> }
          </div>
          <div class="form-field">
            <label for="oc-bodega">{{ ui.WAREHOUSE }}</label>
            @if (warehousesFailed()) {
              <p-inputNumber inputId="oc-bodega" formControlName="bodegaDestinoId" [useGrouping]="false" [min]="1"
                [invalid]="showError('bodegaDestinoId')" [placeholder]="ui.WAREHOUSE_ID" />
              <small class="field-error" role="alert">{{ ui.WAREHOUSES_ERROR }}</small>
            } @else {
              <p-select inputId="oc-bodega" [options]="warehouses()" formControlName="bodegaDestinoId"
                optionLabel="nombre" optionValue="id" [placeholder]="ui.WAREHOUSE_PLACEHOLDER" appendTo="body"
                [loading]="warehousesLoading()" [invalid]="showError('bodegaDestinoId')" [style]="{ width: '100%' }" />
            }
            @if (showError('bodegaDestinoId')) { <small class="field-error">{{ common.REQUIRED }}</small> }
          </div>
          <div class="form-field">
            <label for="oc-emision">{{ ui.ISSUE_DATE }}</label>
            <p-datepicker inputId="oc-emision" formControlName="fechaEmision" dateFormat="dd/mm/yy" [showIcon]="true"
              appendTo="body" [invalid]="showError('fechaEmision')" [style]="{ width: '100%' }" />
            @if (showError('fechaEmision')) { <small class="field-error">{{ common.REQUIRED }}</small> }
          </div>
          <div class="form-field">
            <label for="oc-entrega">{{ ui.EXPECTED_DATE }}</label>
            <p-datepicker inputId="oc-entrega" formControlName="fechaEntregaEsperada" dateFormat="dd/mm/yy"
              [showIcon]="true" [showClear]="true" appendTo="body" [minDate]="form.controls.fechaEmision.value"
              [invalid]="submitted() && form.hasError('dateOrder')" [style]="{ width: '100%' }" />
            @if (submitted() && form.hasError('dateOrder')) { <small class="field-error">{{ ui.DATE_ORDER }}</small> }
          </div>
          <div class="form-field wide">
            <label for="oc-notas">{{ ui.NOTES }}</label>
            <textarea id="oc-notas" pTextarea formControlName="observaciones" rows="2" maxlength="500"></textarea>
          </div>
        </section>

        <section aria-labelledby="oc-lines-title">
          <div class="section-head">
            <h2 id="oc-lines-title">{{ ui.SECTION_LINES }}</h2>
            <p-button [label]="ui.ADD_LINE" icon="pi pi-plus" severity="secondary" [outlined]="true" size="small"
              (onClick)="addLine()" />
          </div>

          <app-scan-scope-bar [message]="scanUi.PURCHASE_ORDER" />

          @if (submitted() && lines.hasError('duplicated')) {
            <p class="field-error" role="alert">{{ ui.LINES_DUPLICATED }}</p>
          }
          @if (lines.length === 0) {
            <p class="field-error" role="alert">{{ ui.LINES_REQUIRED }}</p>
          }

          <div formArrayName="lineas" class="lines">
            @for (line of lines.controls; track line; let i = $index) {
              <div class="line" [formGroupName]="i">
                <div class="form-field product">
                  <label [for]="'oc-prod-' + i">{{ ui.PRODUCT }}</label>
                  <app-producto-picker formControlName="productoId" [inputId]="'oc-prod-' + i"
                    [invalid]="lineInvalid(line, 'productoId')" />
                  @if (lineInvalid(line, 'productoId')) { <small class="field-error">{{ common.REQUIRED }}</small> }
                </div>
                <div class="form-field">
                  <label [for]="'oc-cant-' + i">{{ ui.QUANTITY }}</label>
                  <p-inputNumber [inputId]="'oc-cant-' + i" formControlName="cantidad" [min]="0" [maxFractionDigits]="4"
                    [invalid]="lineInvalid(line, 'cantidad')" [useGrouping]="false" />
                  @if (lineInvalid(line, 'cantidad')) { <small class="field-error">{{ ui.QUANTITY_POSITIVE }}</small> }
                </div>
                <div class="form-field">
                  <label [for]="'oc-precio-' + i">{{ ui.UNIT_PRICE }}</label>
                  <p-inputNumber [inputId]="'oc-precio-' + i" formControlName="precioUnitario" [min]="0"
                    mode="currency" currency="USD" locale="en-US" [maxFractionDigits]="6" [minFractionDigits]="2"
                    [invalid]="lineInvalid(line, 'precioUnitario')" />
                  @if (lineInvalid(line, 'precioUnitario')) { <small class="field-error">{{ ui.PRICE_NON_NEGATIVE }}</small> }
                </div>
                <div class="form-field subtotal">
                  <span class="label">{{ ui.SUBTOTAL }}</span>
                  <strong>{{ subtotals()[i] | currency: 'USD' : 'symbol' : '1.2-2' }}</strong>
                </div>
                <p-button icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true"
                  [pTooltip]="ui.REMOVE_LINE" [ariaLabel]="ui.REMOVE_LINE + ' ' + (i + 1)" (onClick)="removeLine(i)" />
              </div>
            }
          </div>

          <div class="total-row">
            <span>{{ ui.TOTAL }}</span>
            <strong>{{ total() | currency: 'USD' : 'symbol' : '1.2-2' }}</strong>
          </div>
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
    .subtotal { justify-content: center; }
    .label { font-size: 0.875rem; color: var(--p-text-muted-color); }
    .total-row {
      display: flex; justify-content: flex-end; gap: 1rem; align-items: baseline; margin-top: 1rem; font-size: 1.1rem;
    }
    .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.5rem; }
    @container (min-width: 48rem) {
      .line { grid-template-columns: minmax(14rem, 3fr) minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1fr) auto; }
      .subtotal { padding-top: 1.7rem; }
      .line > p-button { margin-top: 1.5rem; }
    }
  `,
})
export class OrdenFormPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ordenes = inject(OrdenCompraService);
  private readonly bodegas = inject(BodegaService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly scanScopes = inject(ScanScopeService);
  private readonly scanFactory = inject(ProductScanScopeFactory);
  readonly scanHandler = inject(ScanHandlerService);

  readonly scanUi = SCAN_UI.SCOPE;
  readonly ui = COMPRAS_UI.FORM;
  readonly common = COMPRAS_UI.COMMON;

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

  readonly form: OrderForm = new FormGroup({
    proveedorId: new FormControl<number | null>(null, Validators.required),
    bodegaDestinoId: new FormControl<number | null>(null, Validators.required),
    fechaEmision: new FormControl<Date | null>(new Date(), Validators.required),
    fechaEntregaEsperada: new FormControl<Date | null>(null),
    observaciones: new FormControl('', { nonNullable: true, validators: Validators.maxLength(500) }),
    lineas: new FormArray<LineForm>([newLine()], { validators: [Validators.required, uniqueProducts] }),
  }, { validators: [datesInOrder] });

  get lines(): FormArray<LineForm> { return this.form.controls.lineas; }

  private readonly value = toSignal(
    this.form.valueChanges.pipe(startWith(null), map(() => this.form.getRawValue())),
    { initialValue: this.form.getRawValue() },
  );
  readonly subtotals = computed(() =>
    this.value().lineas.map(l => roundQuantity((l.cantidad ?? 0) * (l.precioUnitario ?? 0))));
  readonly total = computed(() => roundQuantity(this.subtotals().reduce((sum, s) => sum + s, 0)));

  // New key per unique body: the same key is only reused when retrying an identical submission.
  private idempotencyKey = crypto.randomUUID();
  private lastSubmitted = '';

  constructor() {
    this.scanScopes.bind(this.scanFactory.create(product => this.addScanned(product)), () => !this.loading() && !this.loadError());
    this.loadWarehouses();
    if (this.orderId !== null) { this.loadOrder(); }
  }

  showError(name: 'proveedorId' | 'bodegaDestinoId' | 'fechaEmision'): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || this.submitted());
  }

  lineInvalid(line: LineForm, name: keyof LineForm['controls']): boolean {
    const control = line.controls[name];
    return control.invalid && (control.touched || this.submitted());
  }

  addLine(): void { this.lines.push(newLine()); }
  private addScanned(product: ProductoResponse): ScanFeedback {
    const existing = this.lines.controls.findIndex(line => line.controls.productoId.value === product.id);
    if (existing >= 0) {
      const quantity = (this.lines.at(existing).controls.cantidad.value ?? 0) + 1;
      this.lines.at(existing).controls.cantidad.setValue(quantity);
      focusFieldAfterRender(this.injector, `oc-cant-${existing}`);
      return { severity: 'success', text: SCAN_UI.SCOPE.INCREASED(product.sku, quantity) };
    }
    let index = this.lines.controls.findIndex(line => line.controls.productoId.value === null);
    if (index < 0) { this.addLine(); index = this.lines.length - 1; }
    this.lines.at(index).patchValue({ productoId: product.id, cantidad: 1 });
    focusFieldAfterRender(this.injector, `oc-cant-${index}`);
    return { severity: 'success', text: SCAN_UI.SCOPE.ADDED(product.sku) };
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
      },
      error: (err: UiError) => {
        this.loadError.set(err.status === 404 ? COMPRAS_UI.DETAIL.NOT_FOUND : err.userMessage ?? this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }

  save(): void {
    this.submitted.set(true);
    this.saveError.set(null);
    this.form.markAllAsTouched();
    if (this.form.invalid) { return; }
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

  private toRequest(): OrdenCompraRequest {
    const v = this.form.getRawValue();
    return {
      proveedorId: v.proveedorId!,
      bodegaDestinoId: v.bodegaDestinoId!,
      fechaEmision: toIsoDate(v.fechaEmision!),
      fechaEntregaEsperada: v.fechaEntregaEsperada ? toIsoDate(v.fechaEntregaEsperada) : null,
      observaciones: v.observaciones.trim() || null,
      lineas: v.lineas.map(l => ({ productoId: l.productoId!, cantidad: l.cantidad!, precioUnitario: l.precioUnitario! })),
    };
  }

  private fill(order: OrdenCompra): void {
    this.lines.clear();
    for (const line of order.lineas) {
      const group = newLine();
      group.setValue({ productoId: line.productoId, cantidad: line.cantidad, precioUnitario: line.precioUnitario });
      this.lines.push(group);
    }
    this.form.patchValue({
      proveedorId: order.proveedorId,
      bodegaDestinoId: order.bodegaDestinoId,
      fechaEmision: fromIsoDate(order.fechaEmision),
      fechaEntregaEsperada: order.fechaEntregaEsperada ? fromIsoDate(order.fechaEntregaEsperada) : null,
      observaciones: order.observaciones ?? '',
    });
  }

  private loadWarehouses(): void {
    this.bodegas.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => { this.warehouses.set(list); this.warehousesLoading.set(false); },
      error: () => { this.warehousesFailed.set(true); this.warehousesLoading.set(false); },
    });
  }
}
