import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { GASTOS_UI, PAGOS_UI } from '@core/constants';
import { FormaPago } from '@core/models';
import { GastoService, SessionService } from '@core/services';
import { FundsLookup } from '@core/services/funds-lookup.service';
import { injectCommand } from '@core/utils/command';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDayPipe } from '@shared/pipes/iso-day.pipe';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';

type Dialog = 'approve' | 'reject' | 'void' | 'deliver' | 'return';

@Component({
  selector: 'app-anticipo-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, FundsLookup],
  imports: [ApprovalNoteComponent, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, TagModule, ToastModule, DataDialogComponent,
    LoadErrorComponent, RequiereDirective, RequiereDeshabilitarDirective, IsoDayPipe, UsdPipe],
  styleUrl: '../../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ ui.ADVANCE_TITLE(advance()?.numero ?? '') }}
          @if (advance(); as a) { <p-tag [value]="ui.ADVANCE_STATES[a.estado]" [severity]="ui.SEVERITY[a.estado]" /> }
        </h1>
      </div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/finanzas/gastos" />
    </div>
    @if (error()) {
      <app-load-error [message]="error()" (retry)="resource.reload()" />
    } @else if (advance(); as a) {
      @if (own() && (a.estado === 'SOLICITADO' || a.estado === 'APROBADO' || a.estado === 'ENTREGADO')) {
        <p-message severity="info" [text]="ui.OWN" />
      }
      <div class="actions surface-panel">
        @if (a.estado === 'SOLICITADO' && !own()) {
          <p-button appRequiereDeshabilitar="finanzas.gasto.aprobar" [label]="ui.APPROVE" icon="pi pi-check" (onClick)="open('approve')" />
          <p-button appRequiereDeshabilitar="finanzas.gasto.aprobar" [label]="ui.REJECT" icon="pi pi-times" severity="danger"
            [outlined]="true" (onClick)="open('reject')" />
        }
        @if (a.estado === 'APROBADO' && !own()) {
          <p-button *appRequiere="'finanzas.gasto.pagar'" [label]="ui.DELIVER" icon="pi pi-send" (onClick)="open('deliver')" />
        }
        @if (a.estado === 'ENTREGADO' && !own() && a.saldo > 0) {
          <p-button *appRequiere="'finanzas.gasto.pagar'" [label]="ui.RETURN" icon="pi pi-replay" (onClick)="open('return')" />
        }
        @if (a.estado === 'SOLICITADO' || a.estado === 'APROBADO') {
          <p-button [label]="ui.VOID" icon="pi pi-ban" severity="secondary" [outlined]="true" (onClick)="open('void')" />
        }
      </div>
      <dl class="facts surface-panel">
        <div><dt>{{ ui.EMPLOYEE }}</dt><dd>{{ a.empleadoNombre }}</dd></div>
        <div><dt>{{ ui.DATE }}</dt><dd>{{ a.fecha | isoDay }}</dd></div>
        @if (a.sucursalId) { <div><dt>{{ ui.BRANCH }}</dt><dd>{{ funds.branchName(a.sucursalId) }}</dd></div> }
        <div><dt>{{ ui.AMOUNT }}</dt><dd>{{ a.importe | usd }}</dd></div>
        <div><dt>{{ ui.APPLIED }}</dt><dd>{{ a.aplicado | usd }}</dd></div>
        <div><dt>{{ ui.RETURNED }}</dt><dd>{{ a.devuelto | usd }}</dd></div>
        <div><dt>{{ ui.BALANCE }}</dt><dd><strong>{{ a.saldo | usd }}</strong></dd></div>
        <div><dt>{{ ui.REASON }}</dt><dd>{{ a.motivo }}</dd></div>
        @if (a.motivoDecision) { <div><dt>{{ ui.DECISION_NOTE }}</dt><dd>{{ a.motivoDecision }}</dd></div> }
      </dl>
      <app-approval-note [note]="a.notaAprobacion" />
      <app-data-dialog [(visible)]="visible" [heading]="label()" [confirmLabel]="label()" [fields]="fields()"
        [danger]="dialog() === 'reject' || dialog() === 'void'" [busy]="command.busy()" [failure]="command.failure()" [error]="command.error() || funds.error()"
        (confirmed)="confirm($event)" />
    } @else {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    }
  `,
})
export class AnticipoPageComponent {
  private readonly api = inject(GastoService);
  private readonly session = inject(SessionService);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  private readonly submission = new IdempotentSubmission();

  readonly funds = inject(FundsLookup);
  readonly ui = GASTOS_UI;
  readonly command = injectCommand();
  readonly visible = signal(false);
  readonly dialog = signal<Dialog>('approve');
  readonly resource = rxResource({ stream: () => this.api.anticipo(this.id) });
  readonly advance = computed(() => this.resource.hasValue() ? this.resource.value() : null);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));
  readonly own = computed(() => !this.session.sinSegundaFirma() && this.advance()?.empleadoId === this.session.userId());
  readonly label = computed(() => ({ approve: this.ui.APPROVE, reject: this.ui.REJECT, void: this.ui.VOID, deliver: this.ui.DELIVER,
    return: this.ui.RETURN })[this.dialog()]);
  readonly fields = computed<DataField[]>(() => {
    const money: DataField[] = [
      { key: 'formaPago', label: this.ui.METHOD, type: 'select', required: true, value: 'TRANSFERENCIA', options: PAGOS_UI.METHODS },
      { key: 'cuentaFinancieraId', label: this.ui.ACCOUNT, type: 'select', required: true, options: this.funds.accountOptions() },
    ];
    switch (this.dialog()) {
      case 'approve': return [{ key: 'motivo', label: this.ui.DECISION_NOTE, type: 'textarea' }];
      case 'deliver': return money;
      case 'return': return [{ key: 'importe', label: this.ui.AMOUNT, type: 'money', required: true, min: 0.01,
        max: this.advance()?.saldo, value: this.advance()?.saldo }, ...money];
      default: return [{ key: 'motivo', label: this.ui.REASON, type: 'textarea', required: true }];
    }
  });

  constructor() {
    this.funds.loadRegisters();
  }

  open(dialog: Dialog): void {
    this.dialog.set(dialog);
    this.command.clear();
    if (dialog === 'deliver' || dialog === 'return') this.funds.loadAccounts();
    this.visible.set(true);
  }

  confirm(values: DataValues): void {
    const version = this.advance()!.version;
    const done = () => {
      this.visible.set(false);
      this.submission.reset();
      this.resource.reload();
    };
    const note = (values['motivo'] as string | null) ?? null;
    const money = { formaPago: values['formaPago'] as FormaPago, cuentaFinancieraId: values['cuentaFinancieraId'] as number };
    switch (this.dialog()) {
      case 'approve': this.command.run(this.api.decidirAnticipo(this.id, version, true, note), this.ui.APPROVED, done); break;
      case 'reject': this.command.run(this.api.decidirAnticipo(this.id, version, false, note), this.ui.REJECTED, done); break;
      case 'void': this.command.run(this.api.anularAnticipo(this.id, version, note!), this.ui.VOIDED, done); break;
      case 'deliver': this.command.run(this.api.entregarAnticipo(this.id, { version, ...money }), this.ui.DONE, done); break;
      default: {
        const body = { importe: values['importe'] as number, ...money };
        this.command.run(this.api.devolverAnticipo(this.id, body, this.submission.keyFor(body)), this.ui.DONE, done);
      }
    }
  }
}
