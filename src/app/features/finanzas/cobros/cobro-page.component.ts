import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { COBRAR_UI, COBROS_UI, PAGOS_UI } from '@core/constants';
import { CuentaPorCobrarService } from '@core/services';
import { FundsLookup } from '@core/services/funds-lookup.service';
import { injectCommand } from '@core/utils/command';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDayPipe } from '@shared/pipes/iso-day.pipe';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';
import { refundFields, refundRequest } from './reintegro-fields';

type Dialog = 'apply' | 'refund' | 'reverse';

@Component({
  selector: 'app-cobro-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, FundsLookup],
  imports: [ApprovalNoteComponent, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, TableModule, TagModule, ToastModule, DataDialogComponent,
    LoadErrorComponent, UsuarioNombreComponent, RequiereDirective, RequiereDeshabilitarDirective, IsoDayPipe, UsdPipe],
  styleUrl: '../../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ ui.DETAIL_TITLE(payment()?.numero ?? '') }}
          @if (payment(); as p) { <p-tag [value]="ui.STATES[p.estado]" [severity]="ui.SEVERITY[p.estado]" /> }
        </h1>
      </div>
      <p-button [label]="back" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/finanzas/cobros" />
    </div>
    @if (error()) {
      <app-load-error [message]="error()" (retry)="resource.reload()" />
    } @else if (payment(); as p) {
      @if (command.error() && !visible()) { <p-message severity="error" role="alert" [text]="command.error()" /> }
      @if (p.estado === 'APLICADO') {
        <div class="actions">
          @if (p.disponible > 0) {
            <p-button *appRequiere="'finanzas.cobro.registrar'" [label]="ui.APPLY" icon="pi pi-check" (onClick)="open('apply')" />
            <p-button *appRequiere="'finanzas.reintegro.registrar'" [label]="ui.REFUND" icon="pi pi-replay" severity="secondary"
              [outlined]="true" (onClick)="open('refund')" />
          }
          <p-button appRequiereDeshabilitar="finanzas.cobro.revertir" [label]="ui.REVERSE" icon="pi pi-undo" severity="danger"
            [outlined]="true" (onClick)="open('reverse')" />
        </div>
      }
      <dl class="facts surface-panel">
        <div><dt>{{ ui.CLIENT }}</dt><dd><a [routerLink]="['/finanzas/clientes', p.clienteId]">
          {{ p.clienteCodigo }} · {{ p.clienteNombre }}</a></dd></div>
        <div><dt>{{ ui.DATE }}</dt><dd>{{ p.fecha | isoDay }}</dd></div>
        <div><dt>{{ ui.METHOD }}</dt><dd>{{ methods[p.formaPago] }}</dd></div>
        @if (p.referenciaBancaria) { <div><dt>{{ ui.REFERENCE }}</dt><dd>{{ p.referenciaBancaria }}</dd></div> }
        @if (p.cuentaFinancieraId) { <div><dt>{{ ui.ACCOUNT }}</dt><dd>{{ funds.accountName(p.cuentaFinancieraId) }}</dd></div> }
        @if (p.puntoVentaId) { <div><dt>{{ ui.REGISTER }}</dt><dd>{{ funds.registerName(p.puntoVentaId) }}</dd></div> }
        <div><dt>{{ ui.AMOUNT }}</dt><dd>{{ p.importe | usd }}</dd></div>
        <div><dt>{{ ui.APPLIED }}</dt><dd>{{ p.aplicado | usd }}</dd></div>
        <div><dt>{{ ui.REFUNDED }}</dt><dd>{{ p.reintegrado | usd }}</dd></div>
        <div><dt>{{ ui.AVAILABLE }}</dt><dd><strong>{{ p.disponible | usd }}</strong></dd></div>
        @if (p.creadoPor) { <div><dt>{{ ui.REGISTERED_BY }}</dt><dd><app-usuario-nombre [id]="p.creadoPor" /></dd></div> }
        @if (p.comentario) { <div><dt>{{ ui.COMMENT }}</dt><dd>{{ p.comentario }}</dd></div> }
        @if (p.revertidoPor) { <div><dt>{{ ui.REVERSED_BY }}</dt><dd><app-usuario-nombre [id]="p.revertidoPor" /></dd></div> }
        @if (p.motivoReverso) { <div><dt>{{ ui.REVERSE_REASON }}</dt><dd>{{ p.motivoReverso }}</dd></div> }
      </dl>
      <app-approval-note [note]="p.notaAprobacion" />
      <section class="surface-panel" aria-labelledby="cobro-aplicado">
        <h2 id="cobro-aplicado">{{ applications }}</h2>
        <p-table [value]="p.aplicaciones" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.DOCUMENT }}</th><th class="num">{{ ui.AMOUNT }}</th><th>{{ ui.STATE }}</th><th></th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/finanzas/cuentas-por-cobrar', row.documentoId]">{{ row.referencia }}</a>
                <span class="muted">{{ row.numeroDocumento }}</span></td>
              <td class="num">{{ row.importe | usd }}</td>
              <td>{{ row.revertida ? reversedLabel : activeLabel }}</td>
              <td><div class="cell-actions">
                @if (!row.revertida && p.estado === 'APLICADO') {
                  <p-button *appRequiere="'finanzas.cobro.revertir'" icon="pi pi-times" severity="danger" [text]="true"
                    [ariaLabel]="ui.REVERT_APPLICATION + ' ' + row.referencia" [loading]="command.busy()" (onClick)="unapply(row.id)" />
                }
              </div></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="4" class="empty">{{ noApplications }}</td></tr></ng-template>
        </p-table>
      </section>
      <app-data-dialog [(visible)]="visible" [heading]="heading()" [help]="help()" [confirmLabel]="confirmLabel()"
        [danger]="dialog() === 'reverse'" [fields]="fields()" [busy]="command.busy()" [failure]="command.failure()" [error]="command.error() || funds.error()"
        (confirmed)="confirm($event)" />
    } @else {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    }
  `,
})
export class CobroPageComponent {
  private readonly api = inject(CuentaPorCobrarService);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  private readonly submission = new IdempotentSubmission();

  readonly funds = inject(FundsLookup);
  readonly ui = COBROS_UI;
  readonly back = COBRAR_UI.BACK;
  readonly applications = COBRAR_UI.APPLICATIONS;
  readonly reversedLabel = COBRAR_UI.REVERSED;
  readonly activeLabel = COBRAR_UI.ACTIVE;
  readonly noApplications = COBRAR_UI.NO_APPLICATIONS;
  readonly methods = PAGOS_UI.METHOD_LABELS;
  readonly command = injectCommand();
  readonly visible = signal(false);
  readonly dialog = signal<Dialog>('apply');

  readonly resource = rxResource({ stream: () => this.api.cobro(this.id) });
  readonly payment = computed(() => this.resource.hasValue() ? this.resource.value() : null);
  readonly error = computed(() => resourceError(this.resource, COBRAR_UI.LOAD_ERROR));
  private readonly invoices = rxResource({
    params: () => this.visible() && this.dialog() === 'apply' ? this.payment()?.clienteId : undefined,
    stream: ({ params }) => this.api.listar({ clienteId: params, conSaldo: true }, 0, 100),
  });

  readonly heading = computed(() => {
    const number = this.payment()?.numero ?? '';
    return { apply: this.ui.APPLY_TITLE(number), refund: this.ui.REFUND_TITLE(number), reverse: this.ui.REVERSE }[this.dialog()];
  });
  readonly help = computed(() => {
    const available = (this.payment()?.disponible ?? 0).toFixed(2);
    return { apply: this.ui.APPLY_HELP(available), refund: this.ui.REFUND_HELP(available), reverse: this.ui.REVERSE_HELP }[this.dialog()];
  });
  readonly confirmLabel = computed(() => ({ apply: this.ui.APPLY, refund: this.ui.REFUND, reverse: this.ui.REVERSE })[this.dialog()]);
  readonly fields = computed<DataField[]>(() => {
    const available = this.payment()?.disponible ?? 0;
    if (this.dialog() === 'refund') return refundFields(this.funds, available);
    if (this.dialog() === 'reverse') return [{ key: 'motivo', label: this.ui.REVERSE_REASON, type: 'textarea', required: true }];
    const options = this.invoices.hasValue() ? this.invoices.value().contenido.map(d =>
      ({ value: d.id, label: this.ui.DOCUMENT_OPTION(d.referencia, d.saldo.toFixed(2)) })) : [];
    return [
      { key: 'documentoId', label: this.ui.DOCUMENT, type: 'select', required: true, options },
      { key: 'importe', label: this.ui.AMOUNT, type: 'money', required: true, min: 0.01, max: available },
    ];
  });

  constructor() {
    effect(() => {
      const payment = this.payment();
      untracked(() => {
        if (payment?.cuentaFinancieraId) this.funds.loadAccounts();
        if (payment?.puntoVentaId) this.funds.loadRegisters();
      });
    });
  }

  open(dialog: Dialog): void {
    this.dialog.set(dialog);
    this.command.clear();
    if (dialog === 'refund') {
      this.funds.loadAccounts();
      this.funds.loadRegisters();
    }
    this.visible.set(true);
  }

  unapply(applicationId: number): void {
    this.command.run(this.api.revertirAplicacion(this.id, applicationId), this.ui.APPLICATION_REVERTED, () => this.resource.reload());
  }

  confirm(values: DataValues): void {
    const done = () => {
      this.visible.set(false);
      this.submission.reset();
      this.resource.reload();
    };
    const key = this.submission.keyFor([this.dialog(), values]);
    switch (this.dialog()) {
      case 'apply':
        this.command.run(this.api.aplicarCobro(this.id,
          [{ documentoId: values['documentoId'] as number, importe: values['importe'] as number }], key), this.ui.APPLIED_OK, done);
        break;
      case 'refund':
        this.command.run(this.api.reintegrarCobro(this.id, refundRequest(values), key), this.ui.REFUNDED_OK, done);
        break;
      default:
        this.command.run(this.api.revertirCobro(this.id, this.payment()!.version, values['motivo'] as string), this.ui.REVERSED, done);
    }
  }
}
