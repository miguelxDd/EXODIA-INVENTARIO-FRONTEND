import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { Subscription } from 'rxjs';
import { AGRUPADA_UI } from '@core/constants';
import { FacturaAgrupadaRequest, OrdenCompra, OrdenCompraResumen } from '@core/models';
import { FacturaProveedorService, OrdenCompraService } from '@core/services';
import { businessNow } from '@core/utils/business-date';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { UiError, serverDetail, toIsoDate } from '../ordenes/orden-utils';

const VAT_RATE = 0.13;
const BILLABLE = ['APROBADA', 'PARCIAL', 'RECIBIDA'];
const cents = (value: number) => Math.round(value * 100) / 100;

type LineForm = FormGroup<{ cantidad: FormControl<number | null>; precio: FormControl<number | null> }>;
type PartForm = FormGroup<{ iva: FormControl<number | null>; percepcion: FormControl<number | null>; lineas: FormArray<LineForm> }>;

@Component({
  selector: 'app-factura-agrupada-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, ReactiveFormsModule, RouterLink, ButtonModule, DatePickerModule, FechaInicialDirective, InputNumberModule,
    InputTextModule, MessageModule, SelectModule, FormFieldComponent, ProductoLabelComponent, TerceroPickerComponent],
  templateUrl: './factura-agrupada-page.component.html',
  styles: `
    .part { border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); padding: 0.75rem; margin-bottom: 1rem; }
    .part header { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; }
    .line { display: grid; gap: 0.75rem; grid-template-columns: minmax(12rem, 2fr) repeat(2, minmax(9rem, 1fr)); align-items: end; }
    .totals { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 1.5rem; margin: 0.5rem 0; }
    .actions { display: flex; justify-content: flex-end; gap: 0.5rem; }
    @media (max-width: 40rem) { .line { grid-template-columns: 1fr; } }
  `,
})
export class FacturaAgrupadaPageComponent {
  private readonly invoices = inject(FacturaProveedorService);
  private readonly orders = inject(OrdenCompraService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly submission = new IdempotentSubmission();

  readonly ui = AGRUPADA_UI;
  readonly form = new FormGroup({
    proveedorId: new FormControl<number | null>(null, Validators.required),
    tipo: new FormControl('03', { nonNullable: true }),
    numeroDocumento: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    fechaEmision: new FormControl<Date | null>(businessNow(), Validators.required),
    total: new FormControl<number | null>(null, Validators.required),
    iva: new FormControl<number | null>(null, Validators.required),
    partes: new FormArray<PartForm>([]),
  });
  readonly errors = serverFieldErrors([this.form]);
  readonly orderControl = new FormControl<number | null>(null);

  readonly available = signal<OrdenCompraResumen[]>([]);
  readonly parts = signal<OrdenCompra[]>([]);
  readonly sums = signal<{ subtotal: number; total: number }[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly options = computed(() => this.available()
    .filter(o => !this.parts().some(p => p.id === o.id))
    .map(o => ({ value: o.id, label: `${o.numero} · ${o.fechaEmision}` })));

  private listing?: Subscription;

  constructor() {
    this.form.controls.proveedorId.valueChanges.pipe(takeUntilDestroyed()).subscribe(id => this.loadOrders(id));
    this.orderControl.valueChanges.pipe(takeUntilDestroyed()).subscribe(id => {
      if (id !== null) this.addOrder(id);
    });
    this.form.controls.partes.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.recompute());
  }

  remove(index: number): void {
    this.parts.update(list => list.filter((_, i) => i !== index));
    this.form.controls.partes.removeAt(index);
    this.errors.clear();
  }

  suggestVat(index: number): void {
    // After the typed value reaches the form.
    queueMicrotask(() => {
      const part = this.form.controls.partes.at(index);
      part.controls.iva.setValue(cents(this.subtotalOf(part) * VAT_RATE));
    });
  }

  save(): void {
    if (this.saving()) return;
    this.error.set(null);
    this.errors.clear();
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const request = this.request();
    if (!request) {
      this.error.set(this.ui.TWO_ORDERS);
      return;
    }
    this.saving.set(true);
    this.invoices.registrarAgrupada(request, this.submission.keyFor(request)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: invoices => void this.router.navigate(['/compras/facturas', invoices[0].id]),
      error: (err: UiError) => {
        this.saving.set(false);
        if (!this.errors.show(err) || this.errors.of('partes')) this.error.set(serverDetail(err) || this.ui.SAVE_ERROR);
      },
    });
  }

  request(): FacturaAgrupadaRequest | null {
    const v = this.form.getRawValue();
    const partes = this.parts().flatMap((order, i) => {
      const lineas = v.partes[i].lineas.flatMap((line, row) => line.cantidad
        ? [{ tipo: 'PRODUCTO' as const, lineaOrdenId: order.lineas[row].id, cantidad: line.cantidad, precioUnitario: line.precio ?? 0 }]
        : []);
      if (!lineas.length) return [];
      const iva = v.partes[i].iva ?? 0;
      const percepcion = v.partes[i].percepcion ?? 0;
      return [{
        ordenId: order.id, tipo: v.tipo, numeroDocumento: v.numeroDocumento.trim(), fechaEmision: toIsoDate(v.fechaEmision!),
        diasCredito: 0, iva, percepcion, total: cents(this.subtotalOf(this.form.controls.partes.at(i)) + iva + percepcion), lineas,
      }];
    });
    return partes.length < 2 ? null : { total: v.total!, iva: v.iva!, partes };
  }

  private loadOrders(supplierId: number | null): void {
    this.listing?.unsubscribe();
    this.parts.set([]);
    this.form.controls.partes.clear();
    this.available.set([]);
    if (supplierId === null) return;
    this.listing = this.orders.listar({ proveedorId: supplierId, tamano: 100 }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => this.available.set(page.contenido.filter(o => BILLABLE.includes(o.estado))),
      error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.LOAD_ERROR),
    });
  }

  private addOrder(id: number): void {
    this.orderControl.setValue(null, { emitEvent: false });
    this.loading.set(true);
    this.orders.obtener(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => {
        this.loading.set(false);
        if (order.proveedorId !== this.form.controls.proveedorId.value || this.parts().some(p => p.id === order.id)) return;
        this.parts.update(list => [...list, order]);
        const lineas = order.lineas.map(l => new FormGroup({
          cantidad: new FormControl<number | null>(l.cantidadRecibida || null),
          precio: new FormControl<number | null>(l.neto != null && l.cantidad ? cents(l.neto / l.cantidad) : l.precioUnitario),
        }));
        const part: PartForm = new FormGroup({
          iva: new FormControl<number | null>(null),
          percepcion: new FormControl<number | null>(null),
          lineas: new FormArray<LineForm>(lineas),
        });
        this.form.controls.partes.push(part);
        this.suggestVat(this.form.controls.partes.length - 1);
      },
      error: (err: UiError) => {
        this.loading.set(false);
        this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
      },
    });
  }

  private subtotalOf(part: PartForm): number {
    return cents(part.controls.lineas.getRawValue().reduce((sum, l) => sum + cents((l.cantidad ?? 0) * (l.precio ?? 0)), 0));
  }

  private recompute(): void {
    this.sums.set(this.form.controls.partes.controls.map(part => {
      const subtotal = this.subtotalOf(part);
      return { subtotal, total: cents(subtotal + (part.controls.iva.value ?? 0) + (part.controls.percepcion.value ?? 0)) };
    }));
  }
}
