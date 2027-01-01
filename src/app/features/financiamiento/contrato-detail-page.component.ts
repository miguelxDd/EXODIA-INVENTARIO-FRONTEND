import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { Observable, map } from 'rxjs';
import { PRESTAMOS_UI } from '@core/constants';
import { ContratoPrestamo, CuentaFinanciera, CuotaPrestamo, DevengoInteres, GarantiaPrestamo, PagoPrestamo } from '@core/models';
import { FinanciamientoService, TesoreriaService, SessionService } from '@core/services';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDayPipe } from '@shared/pipes/iso-day.pipe';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { command, resource } from '@shared/utils/resource';
import { businessNow } from '@core/utils/business-date';
import { secondSignatureText } from '@core/utils/second-signature';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';

export type AccionContrato = 'desembolso' | 'pagos' | 'pagos-anticipados' | 'garantias';

@Component({
  selector: 'app-contrato-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, UsdPipe],
  imports: [ApprovalNoteComponent, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, TableModule, TagModule, ToastModule, DataDialogComponent,
    LoadErrorComponent, MotivoDialogComponent, RequiereDirective, RequiereDeshabilitarDirective, IsoDayPipe, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  templateUrl: './contrato-detail-page.component.html',
})
export class ContratoDetailPageComponent {
  private readonly api = inject(FinanciamientoService);
  private readonly toast = inject(MessageService);
  private readonly money = inject(UsdPipe);
  private readonly submission = new IdempotentSubmission();
  private id = 0;

  readonly ui = PRESTAMOS_UI;
  readonly approveHelp = secondSignatureText(this.ui.APPROVE_HELP, this.ui.APPROVE_HELP_EXEMPT);
  readonly item = resource<ContratoPrestamo>();
  readonly schedule = resource<CuotaPrestamo[]>();
  readonly payments = resource<PagoPrestamo[]>();
  readonly accruals = resource<DevengoInteres[]>();
  readonly guarantees = resource<GarantiaPrestamo[]>();
  private readonly accounts = resource<CuentaFinanciera[]>();
  private readonly treasury = inject(TesoreriaService);
  private readonly session = inject(SessionService);
  readonly own = computed(() => !this.session.sinSegundaFirma() && this.item.data()?.creadoPor === this.session.userId());
  readonly acting = command();
  readonly action = signal<AccionContrato | null>(null);
  readonly voiding = signal(false);

  readonly next = computed(() => this.schedule.data()?.find(q => q.estado === 'PENDIENTE') ?? null);
  readonly labels = { desembolso: PRESTAMOS_UI.DISBURSE, pagos: PRESTAMOS_UI.PAY, 'pagos-anticipados': PRESTAMOS_UI.PREPAY, garantias: PRESTAMOS_UI.GUARANTEE };

  readonly help = computed(() => {
    const action = this.action();
    const next = this.next();
    if (action === 'desembolso') return PRESTAMOS_UI.DISBURSE_HELP;
    if (action === 'pagos-anticipados') return PRESTAMOS_UI.PREPAY_HELP;
    return action === 'pagos' && next
      ? PRESTAMOS_UI.PAY_HELP(next.numero, this.money.transform((Math.round(next.capital * 100) + Math.round(next.interes * 100)) / 100))
      : '';
  });

  readonly accountsError = computed(() => (this.action() !== 'garantias' ? this.accounts.error() : null) ?? '');

  readonly fields = computed<DataField[]>(() => {
    const action = this.action();
    if (!action) return [];
    if (action === 'garantias') {
      return [
        { key: 'tipo', label: PRESTAMOS_UI.TYPE, type: 'select', required: true,
          options: Object.entries(PRESTAMOS_UI.GUARANTEE_TYPES).map(([value, label]) => ({ value, label })) },
        { key: 'descripcion', label: PRESTAMOS_UI.DESCRIPTION, type: 'textarea', required: true, maxLength: 250 },
        { key: 'valor', label: PRESTAMOS_UI.VALUE, type: 'money', min: 0.01 },
        { key: 'vigenteHasta', label: PRESTAMOS_UI.VALID_UNTIL, type: 'date' },
      ];
    }
    const money: DataField[] = [
      { key: 'fecha', label: PRESTAMOS_UI.DATE, type: 'date', required: true, value: businessNow() },
      { key: 'cuentaId', label: PRESTAMOS_UI.ACCOUNT, type: 'select', required: true,
        options: (this.accounts.data() ?? []).filter(a => a.activa).map(a => ({ value: a.id, label: `${a.codigo} · ${a.nombre}` })) },
      { key: 'referenciaBancaria', label: PRESTAMOS_UI.BANK_REF, type: 'text', maxLength: 100 },
    ];
    return action === 'pagos-anticipados'
      ? [{ key: 'capital', label: PRESTAMOS_UI.PREPAY_AMOUNT, type: 'money', required: true, min: 0.01 },
         { key: 'modalidad', label: PRESTAMOS_UI.MODE, type: 'select', required: true, options: PRESTAMOS_UI.MODES, value: 'REDUCIR_CUOTA' },
         ...money]
      : money;
  });

  constructor() {
    inject(ActivatedRoute).paramMap.pipe(map(p => Number(p.get('id'))), takeUntilDestroyed()).subscribe(id => {
      this.id = id;
      this.load();
    });
  }

  stateName(row: CuotaPrestamo): string { return PRESTAMOS_UI.QUOTA_STATES[row.estado]; }
  paymentType(row: PagoPrestamo): string { return PRESTAMOS_UI.PAYMENT_TYPES[row.tipo]; }
  guaranteeType(row: GarantiaPrestamo): string { return PRESTAMOS_UI.GUARANTEE_TYPES[row.tipo]; }

  load(): void {
    this.item.load(this.api.obtener(this.id));
    this.schedule.load(this.api.cronograma(this.id));
    this.payments.load(this.api.pagos(this.id));
    this.accruals.load(this.api.devengos(this.id));
    this.guarantees.load(this.api.garantias(this.id));
  }

  open(action: AccionContrato): void {
    this.acting.reset();
    this.submission.reset();
    if (action !== 'garantias') this.accounts.load(this.treasury.cuentas());
    this.action.set(action);
  }

  approve(): void {
    this.finish(this.api.aprobar(this.id, this.item.data()!.version));
  }

  voidContract(reason: string): void {
    this.finish(this.api.anular(this.id, this.item.data()!.version, reason));
  }

  run(values: DataValues): void {
    const action = this.action()!;
    if (action === 'garantias') return this.finish(this.api.agregarGarantia(this.id, values));
    const body = { version: this.item.data()!.version, ...values };
    this.finish(this.api.mover(this.id, action, body, this.submission.keyFor(body)));
  }

  private finish(request: Observable<unknown>): void {
    this.acting.run(request, () => {
      this.action.set(null);
      this.voiding.set(false);
      this.toast.add({ severity: 'success', summary: this.ui.DONE });
      this.load();
    });
  }
}
