import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, Injector } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SelectModule } from 'primeng/select';
import { catchError, forkJoin, map, of, startWith } from 'rxjs';
import { COMPRAS_UI, FACTURA_UI, FISCAL_UI, LINEA_UI } from '@core/constants';
import { CargoTercero, ClaseFactura, DteLeido, FacturaRequest, LineaFacturaRequest, OrdenCompra, OrdenCompraResumen } from '@core/models';
import { FacturaProveedorService, OrdenCompraService, ProductoCacheService, ProductoService, SessionService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { ChargeForm, FacturaCargosComponent, chargeForm } from './factura-cargos.component';
import { UiError, serverDetail } from '../ordenes/orden-utils';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';

const BILLABLE = ['APROBADA', 'PARCIAL', 'RECIBIDA', 'CERRADA'];
const MAX_DTE_BYTES = 300_000;

type LineForm = FormGroup<{
  incluir: FormControl<boolean>;
  lineaOrdenId: FormControl<number | null>;
  cantidad: FormControl<number | null>;
  precioUnitario: FormControl<number | null>;
}>;

const lineForm = (lineaOrdenId: number | null, cantidad: number | null, precioUnitario: number | null): LineForm => new FormGroup({
  incluir: new FormControl(true, { nonNullable: true }),
  lineaOrdenId: new FormControl<number | null>(lineaOrdenId),
  cantidad: new FormControl<number | null>(cantidad),
  precioUnitario: new FormControl<number | null>(precioUnitario),
});

const round = (value: number, decimals = 2) => Number(value.toFixed(decimals));

@Component({
  selector: 'app-factura-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, ReactiveFormsModule, RouterLink, ButtonModule, CheckboxModule, InputNumberModule, InputTextModule,
    MessageModule, SelectButtonModule, SelectModule, FormFieldComponent, ProductoLabelComponent, TerceroLabelComponent,
    TerceroPickerComponent, FacturaCargosComponent],
  templateUrl: './factura-form-page.component.html',
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1rem; }
    .grid { display: grid; gap: 0.75rem; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); }
    .line {
      display: grid; gap: 0.75rem; align-items: end; padding: 0.75rem; grid-template-columns: 1fr;
      border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius);
    }
    .muted { color: var(--p-text-muted-color); }
    .buttons { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.5rem; }
    form { container-type: inline-size; }
    @container (min-width: 45rem) {
      .line { grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr) minmax(7rem, auto); }
    }
  `,
})
export class FacturaFormPageComponent {
  private readonly invoices = inject(FacturaProveedorService);
  private readonly orders = inject(OrdenCompraService);
  private readonly products = inject(ProductoService);
  private readonly productNames = inject(ProductoCacheService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private idempotencyKey = crypto.randomUUID();
  private codes = new Map<string, number>();
  private dteContent: string | null = null;

  readonly ui = FACTURA_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly orderOptions = signal<{ value: number; label: string }[]>([]);
  readonly order = signal<OrdenCompra | null>(null);
  readonly fiscal = FISCAL_UI;
  readonly dte = signal<DteLeido | null>(null);
  readonly lineOptions = signal<{ value: number; label: string }[]>([]);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  readonly orderControl = new FormControl<number | null>(null);
  readonly kinds = (['MERCADERIA', 'GASTO'] as const).map(value => ({ value, label: FACTURA_UI.KINDS[value] }));
  readonly kind = new FormControl<ClaseFactura>('MERCADERIA', { nonNullable: true });
  private readonly kindValue = toSignal(this.kind.valueChanges, { initialValue: this.kind.value });
  readonly expense = computed(() => this.kindValue() === 'GASTO');
  readonly expenseForm = new FormGroup({
    proveedorId: new FormControl<number | null>(null, Validators.required),
    cargos: new FormArray<ChargeForm>([]),
  });
  readonly charges = signal<CargoTercero[]>([]);
  readonly chargesLoading = signal(false);
  readonly chargesError = signal<string | null>(null);
  private readonly expenseValues = toSignal(
    this.expenseForm.valueChanges.pipe(startWith(null), map(() => this.expenseForm.getRawValue())), { requireSync: true });
  readonly form = new FormGroup({
    tipo: new FormControl('03', { nonNullable: true }),
    numeroDocumento: new FormControl('', { nonNullable: true }),
    fechaEmision: new FormControl('', { nonNullable: true }),
    diasCredito: new FormControl(0, { nonNullable: true }),
    iva: new FormControl<number | null>(null),
    percepcion: new FormControl<number | null>(null),
    retencionIva: new FormControl<number | null>(null),
    retencionRenta: new FormControl<number | null>(null),
    total: new FormControl<number | null>(null),
    cargos: new FormControl<number | null>(null),
    descuento: new FormControl<number | null>(null),
    lineas: new FormArray<LineForm>([]),
  });

  private readonly values = toSignal(this.form.valueChanges.pipe(startWith(null), map(() => this.form.getRawValue())),
    { requireSync: true });

  /** What the typed lines add up to, to compare with the document before sending. */
  readonly computedSubtotal = computed(() => {
    const read = this.dte();
    if (read) return round(read.total - read.iva - read.percepcion + read.retencionIva + read.retencionRenta);
    if (this.expense()) return round(this.expenseValues().cargos.reduce((sum, c) => sum + (c.importe ?? 0), 0));
    const v = this.values();
    const lines = v.lineas.filter(l => l.incluir).reduce((sum, l) => sum + round((l.cantidad ?? 0) * (l.precioUnitario ?? 0)), 0);
    return round(lines + (v.cargos ?? 0) - (v.descuento ?? 0));
  });

  get lines(): FormArray<LineForm> { return this.form.controls.lineas; }

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form, this.expenseForm]);
  readonly chargeError = computed(() => this.fieldErrors.of('cargoId') ?? this.fieldErrors.of('lineas'));
  readonly estimateError = computed(() => this.fieldErrors.of('estimado'));
  private sentRows: number[] = [];

  constructor() {
    this.orderControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(id => this.pick(id));
    this.kind.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.error.set(null);
      this.fieldErrors.clear();
      this.loadCharges();
    });
    const preset = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('ordenId')) || null;
    this.orders.listar({ tamano: 100 }).pipe(takeUntilDestroyed()).subscribe({
      next: page => {
        this.orderOptions.set(page.contenido.filter(o => BILLABLE.includes(o.estado)).map(o => this.option(o)));
        if (preset) this.orderControl.setValue(preset);
      },
      error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.FORM.LOAD_ERROR),
    });
  }

  productOf(lineaOrdenId: number | null): number | null {
    return this.order()?.lineas.find(l => l.id === lineaOrdenId)?.productoId ?? null;
  }

  descriptionOf(lineaOrdenId: number | null): string {
    return this.order()?.lineas.find(l => l.id === lineaOrdenId)?.descripcion || LINEA_UI.NO_DESCRIPTION;
  }

  loadFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > MAX_DTE_BYTES) {
      this.error.set(this.ui.FORM.DTE_TOO_LARGE);
      return;
    }
    void file.text().then(content => this.readDte(content));
  }

  readDte(content: string): void {
    this.error.set(null);
    this.invoices.leerDte(content).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: dte => {
        this.dteContent = content;
        this.dte.set(dte);
        this.fill();
      },
      error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.FORM.DTE_ERROR),
    });
  }

  removeDte(): void {
    this.dteContent = null;
    this.dte.set(null);
    this.fill();
  }

  save(): void {
    if (this.saving()) return;
    if (this.expense() && this.order() && this.expenseForm.invalid) {
      this.expenseForm.markAllAsTouched();
      focusFirstError(this.fieldInjector);
      return;
    }
    const request = this.request();
    if (typeof request === 'string') {
      this.error.set(request);
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.invoices.registrar(request, this.idempotencyKey).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: invoice => void this.router.navigate(['/compras', 'facturas', invoice.id]),
      error: (err: UiError) => {
        const named = this.fieldErrors.show(err, { lineas: this.sentRows });
        if (named) focusFirstError(this.fieldInjector);
        this.saving.set(false);
        // A rejected command keeps nothing: the corrected one is a new command.
        if (err.status && err.status < 500) this.idempotencyKey = crypto.randomUUID();
        const underField = named && this.expense() && (this.fieldErrors.of('proveedorId') || this.chargeError() || this.estimateError());
        this.error.set(underField ? null : serverDetail(err) || this.ui.FORM.SAVE_ERROR);
      },
    });
  }

  /** The request, or why it cannot be sent yet. */
  request(): FacturaRequest | string {
    const order = this.order();
    if (!order) return this.ui.FORM.ORDER_PLACEHOLDER;
    const v = this.form.getRawValue();
    const read = this.dte();
    const lines: LineaFacturaRequest[] = [];
    const rows: number[] = [];
    this.sentRows = rows;
    if (this.expense()) {
      for (const charge of this.expenseForm.getRawValue().cargos) {
        lines.push({ tipo: 'CARGO', cargoId: charge.cargoId!, importe: charge.importe!, estimado: charge.estimado ?? undefined });
      }
    } else if (read) {
      let product = 0;
      for (const line of read.lineas) {
        if (line.tipo !== 'PRODUCTO') {
          lines.push({ tipo: line.tipo, descripcion: line.descripcion ?? undefined, importe: line.importe });
          continue;
        }
        rows[lines.length] = product;
        const chosen = v.lineas[product++].lineaOrdenId;
        if (chosen === null) return this.ui.FORM.UNMATCHED;
        lines.push({
          tipo: 'PRODUCTO', lineaOrdenId: chosen, descripcion: line.descripcion ?? undefined,
          codigoProveedor: line.codigo?.slice(0, 50) ?? undefined, cantidad: line.cantidad ?? 0,
          precioUnitario: line.precioUnitario ?? 0, descuento: line.descuento, importe: line.importe,
        });
      }
    } else {
      for (const [row, line] of v.lineas.entries()) {
        if (line.incluir && line.cantidad) {
          rows[lines.length] = row;
          lines.push({ tipo: 'PRODUCTO', lineaOrdenId: line.lineaOrdenId!, cantidad: line.cantidad, precioUnitario: line.precioUnitario ?? 0 });
        }
      }
      if (v.cargos) lines.push({ tipo: 'CARGO', importe: v.cargos });
      if (v.descuento) lines.push({ tipo: 'DESCUENTO', importe: v.descuento });
    }
    if (lines.length === 0) return this.ui.FORM.NO_LINES;
    const base = {
      ordenId: order.id, diasCredito: v.diasCredito ?? 0, lineas: lines,
      ...(this.expense() ? { proveedorId: this.expenseForm.controls.proveedorId.value! } : {}),
    };
    if (read) return { ...base, dte: this.dteContent! };
    // Compras asks for the DTE 14 itself, so that purchase may have no number yet.
    if ((!v.numeroDocumento.trim() && v.tipo !== '14') || !v.fechaEmision || v.total === null) return this.ui.FORM.REQUIRED;
    return {
      ...base, tipo: v.tipo, numeroDocumento: v.numeroDocumento.trim(), fechaEmision: v.fechaEmision, total: v.total,
      iva: v.iva ?? 0, percepcion: v.percepcion ?? 0, retencionIva: v.retencionIva ?? 0, retencionRenta: v.retencionRenta ?? 0,
    };
  }

  loadCharges(): void {
    const order = this.order();
    this.expenseForm.controls.cargos.clear();
    this.charges.set([]);
    this.chargesError.set(null);
    if (!order || !this.expense()) return;
    this.chargesLoading.set(true);
    this.invoices.cargosTerceros(order.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.chargesLoading.set(false);
        if (this.order()?.id !== order.id || !this.expense()) return;
        const pending = list.filter(c => c.pendiente > 0);
        this.charges.set(pending);
        this.expenseForm.controls.cargos.clear();
        if (pending.length) {
          this.expenseForm.controls.cargos.push(chargeForm(() => this.charges(), pending.length === 1 ? pending[0].cargoId : null));
        }
      },
      error: (err: UiError) => {
        this.chargesLoading.set(false);
        this.chargesError.set(serverDetail(err) || this.ui.EXPENSE.LOAD_ERROR);
      },
    });
  }

  addCharge(): void {
    this.expenseForm.controls.cargos.push(chargeForm(() => this.charges(), null));
  }

  removeCharge(index: number): void {
    this.expenseForm.controls.cargos.removeAt(index);
  }

  private option(order: OrdenCompraResumen): { value: number; label: string } {
    return { value: order.id, label: `${order.numero} · ${order.fechaEmision}` };
  }

  private pick(id: number | null): void {
    this.order.set(null);
    this.lines.clear();
    this.loadCharges();
    if (id === null) return;
    this.error.set(null);
    this.orders.obtener(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => {
        // The provider codes only help to match: without them the user picks each line.
        const supplierCodes = this.invoices.codigos(order.proveedorId).pipe(catchError(() => of([])));
        const names = this.session.can('catalogo.producto.consultar')
          ? forkJoin(order.lineas.map(l => l.productoId === null ? of(l.descripcion ?? null)
            : this.products.obtenerPorId(l.productoId).pipe(map(p => `${p.sku} · ${p.nombre}`), catchError(() => of(null)))))
          : of(order.lineas.map(() => null));
        forkJoin([supplierCodes, names]).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(([codes, labels]) => {
          this.codes = new Map(codes.map(c => [c.codigo, c.productoId]));
          this.lineOptions.set(order.lineas.map((l, i) => ({ value: l.id, label: labels[i] ?? `${i + 1}` })));
          this.productNames.ensure(order.lineas.flatMap(l => l.productoId ?? []));
          this.order.set(order);
          this.fill();
          this.loadCharges();
        });
      },
      error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.FORM.LOAD_ERROR),
    });
  }

  private fill(): void {
    const order = this.order();
    this.lines.clear();
    if (!order) return;
    const read = this.dte();
    if (read) {
      for (const line of read.lineas.filter(l => l.tipo === 'PRODUCTO')) {
        const product = line.codigo ? this.codes.get(line.codigo) : undefined;
        const match = order.lineas.find(l => l.productoId === product)
          ?? (order.lineas.length === 1 ? order.lineas[0] : undefined);
        this.lines.push(lineForm(match?.id ?? null, line.cantidad, line.precioUnitario));
      }
      return;
    }
    for (const line of order.lineas) {
      const net = line.neto != null && line.cantidad ? round(line.neto / line.cantidad, 6) : line.precioUnitario;
      this.lines.push(lineForm(line.id, line.cantidadRecibida || line.cantidad, net));
    }
  }
}
