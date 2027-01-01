import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, FormRecord, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, of, switchMap, tap } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { ANTICIPOS_PAGO_UI, ANTICIPO_ORDEN_UI, PAGOS_UI } from '@core/constants';
import { CuentaResumen, FormaPago, PagoRequest } from '@core/models';
import { CuentaPorPagarService, OrdenCompraService, SessionService } from '@core/services';
import { FundsLookup } from '@core/services/funds-lookup.service';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { UiError, serverDetail, toIsoDate } from '../../compras/ordenes/orden-utils';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { businessNow, dayEnd } from '@core/utils/business-date';

const PAYABLE_ORDERS = ['APROBADA', 'PARCIAL', 'RECIBIDA'];

@Component({
  selector: 'app-pago-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, IsoDatePipe, ReactiveFormsModule, RouterLink, ButtonModule, DatePickerModule, FechaInicialDirective, InputNumberModule,
    InputTextModule, MessageModule, SelectModule, TableModule, FormFieldComponent, CheckboxModule, TerceroPickerComponent],
  providers: [FundsLookup],
  templateUrl: './pago-form-page.component.html',
  styles: `
    .num { text-align: right; white-space: nowrap; }
    .reason { color: var(--p-text-muted-color); display: block; font-size: 0.85rem; }
    .pay-cell { display: flex; gap: 0.25rem; justify-content: flex-end; align-items: center; }
    .total { text-align: right; font-size: 1.1rem; margin: 0.75rem 0; }
    .form-check { margin-bottom: var(--space-md); }
  `,
})
export class PagoFormPageComponent {
  private readonly api = inject(CuentaPorPagarService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;
  private readonly submission = new IdempotentSubmission();
  private readonly orders = inject(OrdenCompraService);

  readonly ui = PAGOS_UI;
  readonly today = dayEnd(businessNow());
  readonly form = new FormGroup({
    anticipo: new FormControl(false, { nonNullable: true }),
    terceroId: new FormControl<number | null>(null),
    importe: new FormControl<number | null>(null),
    cuentaFinancieraId: new FormControl<number | null>(null),
    ordenNumero: new FormControl<string | null>(null),
    proveedorId: new FormControl<number | null>(null, Validators.required),
    fecha: new FormControl<Date | null>(businessNow(), Validators.required),
    formaPago: new FormControl<FormaPago>('TRANSFERENCIA', { nonNullable: true, validators: Validators.required }),
    referenciaBancaria: new FormControl('', { nonNullable: true }),
    comentario: new FormControl('', { nonNullable: true }),
  });
  readonly amounts = new FormRecord<FormControl<number | null>>({});
  readonly suppliers = signal<{ id: number; label: string }[] | null>(null);
  readonly documents = signal<CuentaResumen[] | null>(null);
  readonly sum = signal(0);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly hasSuppliers = computed(() => (this.suppliers()?.length ?? 0) > 0);

  readonly advance = ANTICIPOS_PAGO_UI;
  readonly orderUi = ANTICIPO_ORDEN_UI;
  readonly canPickOrder = inject(SessionService).can('compras.orden.consultar');
  readonly orderOptions = signal<{ value: string; label: string }[]>([]);
  readonly funds = inject(FundsLookup);
  readonly accountOptions = this.funds.accountOptions;
  readonly isAdvance = toSignal(this.form.controls.anticipo.valueChanges, { initialValue: false });

  constructor() {
    if (inject(SessionService).can('tesoreria.cuenta.consultar')) this.funds.loadAccounts();
    this.form.controls.anticipo.valueChanges.pipe(takeUntilDestroyed()).subscribe(advance => {
      const supplier = this.form.controls.proveedorId;
      if (advance) supplier.disable(); else supplier.enable();
    });
    this.form.controls.terceroId.valueChanges.pipe(
      tap(() => {
        this.orderOptions.set([]);
        this.form.controls.ordenNumero.setValue(null);
      }),
      switchMap(id => id && this.canPickOrder
        ? this.orders.listar({ proveedorId: id, tamano: 100 }).pipe(catchError(() => of(null)))
        : of(null)),
      takeUntilDestroyed(),
    ).subscribe(page => this.orderOptions.set((page?.contenido ?? []).filter(o => PAYABLE_ORDERS.includes(o.estado))
      .map(o => ({ value: o.numero, label: `${o.numero} · ${o.fechaEmision}` }))));
    this.amounts.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.sum.set(this.total()));
    this.form.controls.proveedorId.valueChanges.pipe(takeUntilDestroyed()).subscribe(id => this.loadDocuments(id));
    this.loadSuppliers();
  }

  loadSuppliers(): void {
    this.error.set(null);
    this.api.saldos().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: balances => {
        this.suppliers.set(balances.proveedores.map(p => ({ id: p.proveedorId, label: `${p.codigo} · ${p.nombre}` })));
        const wanted = Number(this.params.get('proveedorId'));
        if (balances.proveedores.some(p => p.proveedorId === wanted)) this.form.controls.proveedorId.setValue(wanted);
      },
      error: () => this.error.set(this.ui.LOAD_ERROR),
    });
  }

  payable(row: CuentaResumen): boolean { return row.estado === 'PENDIENTE' || row.estado === 'PARCIAL'; }

  payAll(row: CuentaResumen): void { this.amounts.controls[row.id].setValue(row.saldo); }

  request(): PagoRequest {
    const value = this.form.getRawValue();
    const base = {
      fecha: toIsoDate(value.fecha!),
      formaPago: value.formaPago,
      referenciaBancaria: value.referenciaBancaria.trim() || null,
      comentario: value.comentario.trim() || null,
      ...(value.cuentaFinancieraId ? { cuentaFinancieraId: value.cuentaFinancieraId } : {}),
    };
    if (value.anticipo) {
      return {
        ...base, aplicaciones: [], proveedorId: value.terceroId ?? undefined, importe: value.importe ?? undefined,
        ...(value.ordenNumero ? { ordenNumero: value.ordenNumero } : {}),
      };
    }
    return {
      ...base,
      aplicaciones: Object.entries(this.amounts.getRawValue())
        .filter(([, amount]) => (amount ?? 0) > 0)
        .map(([id, amount]) => ({ documentoId: Number(id), importe: amount! })),
    };
  }

  save(): void {
    if (this.saving()) return;
    this.error.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const request = this.request();
    const advance = this.form.controls.anticipo.value;
    if (advance ? !(request.proveedorId && request.importe) : !request.aplicaciones?.length) {
      this.error.set(advance ? this.advance.AMOUNT_REQUIRED : this.ui.NOTHING);
      return;
    }
    this.saving.set(true);
    this.api.pagar(request, this.submission.keyFor(request)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: payment => void this.router.navigate(['/finanzas/pagos', payment.id]),
      error: (err: UiError) => {
        this.saving.set(false);
        this.error.set(serverDetail(err) || this.ui.SAVE_ERROR);
      },
    });
  }

  private total(): number {
    const cents = Object.values(this.amounts.getRawValue()).reduce<number>((sum, v) => sum + Math.round((v ?? 0) * 100), 0);
    return cents / 100;
  }

  private loadDocuments(supplierId: number | null): void {
    this.documents.set(null);
    for (const key of Object.keys(this.amounts.controls)) this.amounts.removeControl(key);
    if (!supplierId) return;
    this.api.listar({ proveedorId: supplierId, conSaldo: true }, 0, 100).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        const wanted = Number(this.params.get('documentoId'));
        for (const row of page.contenido) {
          if (!this.payable(row)) continue;
          this.amounts.addControl(String(row.id), new FormControl<number | null>(row.id === wanted ? row.saldo : null));
        }
        this.sum.set(this.total());
        this.documents.set(page.contenido);
      },
      error: () => this.error.set(this.ui.LOAD_ERROR),
    });
  }
}
