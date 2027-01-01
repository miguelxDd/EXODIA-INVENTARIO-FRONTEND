import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { CAJAS_UI } from '@core/constants';
import { EstadoVale, Reposicion, Vale } from '@core/models';
import { CajaService, SessionService } from '@core/services';
import { FundsLookup } from '@core/services/funds-lookup.service';
import { injectCommand } from '@core/utils/command';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';

type Action = 'voucher' | 'reject' | 'replenish';

@Component({
  selector: 'app-fondo-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, FundsLookup],
  imports: [ApprovalNoteComponent, RouterLink, ButtonModule, MessageModule, TableModule, TagModule, ToastModule, DataDialogComponent, LoadErrorComponent,
    RequiereDeshabilitarDirective, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ fund() ? fund()!.codigo + ' · ' + fund()!.nombre : ui.PETTY.TITLE }}</h1></div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/cajas/chica" />
    </div>
    @if (command.error() && !visible()) { <p-message severity="error" role="alert" [text]="command.error()" /> }
    @if (error()) {
      <app-load-error [message]="error()" (retry)="reload()" />
    } @else {
      @if (fund(); as f) {
        <div class="surface-panel">
          <dl class="facts">
            <div><dt>{{ ui.PETTY.FIXED }}</dt><dd>{{ f.montoFijo | usd }}</dd></div>
            <div><dt>{{ ui.PETTY.BALANCE }}</dt><dd><strong>{{ f.saldo | usd }}</strong></dd></div>
            <div><dt>{{ ui.PETTY.LIMIT }}</dt><dd>{{ f.limiteVale | usd }}</dd></div>
          </dl>
          <div class="actions">
            <p-button appRequiereDeshabilitar="tesoreria.cajachica.gestionar" [label]="ui.PETTY.NEW_VOUCHER" icon="pi pi-plus" (onClick)="open('voucher')" />
            <p-button appRequiereDeshabilitar="tesoreria.cajachica.gestionar" [label]="ui.PETTY.REPLENISH" icon="pi pi-refresh"
              severity="secondary" [outlined]="true" (onClick)="open('replenish')" />
          </div>
        </div>
      }
      <section class="surface-panel" aria-labelledby="vales">
        <h2 id="vales">{{ ui.PETTY.VOUCHERS }}</h2>
        <p-table [value]="vouchers()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header><tr><th>{{ ui.NUMBER }}</th><th>{{ ui.CONCEPT }}</th><th class="num">{{ ui.AMOUNT }}</th>
            <th>{{ ui.STATE }}</th><th><span class="sr-only">{{ ui.ACTIONS }}</span></th></tr></ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ row.numero }}</td>
              <td class="wrap">{{ row.concepto }} <span class="muted">{{ row.beneficiario }} {{ row.comprobante }}</span>
                @if (row.motivoRechazo) { <span class="muted">{{ row.motivoRechazo }}</span> }</td>
              <td class="num">{{ row.importe | usd }}</td>
              <td><p-tag [value]="stateName(row.estado)" [severity]="severity(row.estado)" /><app-approval-note [note]="row.notaAprobacion" /></td>
              <td><div class="cell-actions">
                @if (row.estado === 'PENDIENTE') {
                  @if (row.registradoPor === blockedAuthor()) {
                    <span class="muted">{{ ui.OWN }}</span>
                  } @else {
                    <p-button appRequiereDeshabilitar="tesoreria.cajachica.aprobar" [label]="ui.APPROVE" size="small" (onClick)="approveVoucher(row)" />
                    <p-button appRequiereDeshabilitar="tesoreria.cajachica.aprobar" [label]="ui.REJECT" size="small" severity="danger"
                      [outlined]="true" (onClick)="open('reject', row)" />
                  }
                }
              </div></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="5" class="empty">{{ ui.PETTY.NO_VOUCHERS }}</td></tr></ng-template>
        </p-table>
      </section>
      <section class="surface-panel" aria-labelledby="rep">
        <h2 id="rep">{{ ui.PETTY.REPLENISHMENTS }}</h2>
        <p-table [value]="replenishments()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header><tr><th>{{ ui.NUMBER }}</th><th class="num">{{ ui.AMOUNT }}</th><th>{{ ui.STATE }}</th>
            <th><span class="sr-only">{{ ui.ACTIONS }}</span></th></tr></ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ row.numero }}</td>
              <td class="num">{{ row.importe | usd }}</td>
              <td><p-tag [value]="stateName(row.estado)" [severity]="severity(row.estado)" /><app-approval-note [note]="row.notaAprobacion" /></td>
              <td><div class="cell-actions">
                @if (row.estado === 'PENDIENTE') {
                  @if (row.registradaPor === blockedAuthor()) {
                    <span class="muted">{{ ui.OWN }}</span>
                  } @else {
                    <p-button appRequiereDeshabilitar="tesoreria.cajachica.aprobar" [label]="ui.APPROVE" size="small" (onClick)="decideReplenishment(row, true)" />
                    <p-button appRequiereDeshabilitar="tesoreria.cajachica.aprobar" [label]="ui.REJECT" size="small" severity="danger"
                      [outlined]="true" (onClick)="decideReplenishment(row, false)" />
                  }
                }
              </div></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="4" class="empty">{{ ui.PETTY.NO_REPLENISHMENTS }}</td></tr></ng-template>
        </p-table>
      </section>
    }
    <app-data-dialog [(visible)]="visible" [heading]="label()" [confirmLabel]="action() === 'voucher' ? ui.PETTY.SAVE : label()" [fields]="fields()" [danger]="action() === 'reject'"
      [busy]="command.busy()" [failure]="command.failure()" [error]="funds.error()" (confirmed)="confirm($event)" />
  `,
})
export class FondoPageComponent {
  private readonly api = inject(CajaService);
  private readonly session = inject(SessionService);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  private readonly submission = new IdempotentSubmission();

  readonly funds = inject(FundsLookup);
  readonly ui = CAJAS_UI;
  readonly command = injectCommand();
  readonly visible = signal(false);
  readonly action = signal<Action>('voucher');
  /** Whose records this person cannot decide on; nobody's for an exempt administrator. */
  readonly blockedAuthor = computed(() => this.session.sinSegundaFirma() ? -1 : this.session.userId());
  private target: Vale | null = null;
  private readonly fundResource = rxResource({ stream: () => this.api.fondo(this.id) });
  private readonly vouchersResource = rxResource({ stream: () => this.api.vales(this.id) });
  private readonly replenishmentsResource = rxResource({ stream: () => this.api.reposiciones(this.id) });
  readonly fund = computed(() => this.fundResource.hasValue() ? this.fundResource.value() : null);
  readonly vouchers = computed(() => this.vouchersResource.hasValue() ? this.vouchersResource.value() : []);
  readonly replenishments = computed(() => this.replenishmentsResource.hasValue() ? this.replenishmentsResource.value() : []);
  readonly error = computed(() => resourceError(this.fundResource, this.ui.LOAD_ERROR)
    || resourceError(this.vouchersResource, this.ui.LOAD_ERROR));
  readonly label = computed(() => ({ voucher: this.ui.PETTY.NEW_VOUCHER, reject: this.ui.REJECT, replenish: this.ui.PETTY.REPLENISH })[this.action()]);
  readonly fields = computed<DataField[]>(() => {
    if (this.action() === 'reject') return [{ key: 'motivo', label: this.ui.REASON, type: 'textarea', required: true }];
    if (this.action() === 'replenish') {
      return [{ key: 'cuentaId', label: this.ui.PETTY.PAY_FROM, type: 'select', required: true, options: this.funds.accountOptions() }];
    }
    return [
      { key: 'importe', label: this.ui.AMOUNT, type: 'money', required: true, min: 0.01, max: this.fund()?.limiteVale },
      { key: 'concepto', label: this.ui.CONCEPT, type: 'text', required: true, maxLength: 250 },
      { key: 'beneficiario', label: this.ui.PETTY.PAYEE, type: 'text', required: true, maxLength: 150 },
      { key: 'comprobante', label: this.ui.PETTY.PROOF, type: 'text', maxLength: 60 },
    ];
  });

  stateName(state: unknown): string { return this.ui.PETTY.STATES[state as EstadoVale]; }

  severity(state: unknown) {
    if (state === 'PENDIENTE') return 'warn' as const;
    return state === 'APROBADO' || state === 'APROBADA' ? 'success' as const : 'danger' as const;
  }

  reload(): void {
    this.fundResource.reload();
    this.vouchersResource.reload();
    this.replenishmentsResource.reload();
  }

  open(action: Action, voucher: Vale | null = null): void {
    this.action.set(action);
    this.target = voucher;
    this.command.clear();
    if (action === 'replenish') this.funds.loadAccounts();
    this.visible.set(true);
  }

  approveVoucher(voucher: Vale): void {
    this.command.run(this.api.aprobarVale(voucher.id, voucher.version), this.ui.APPROVED, () => this.reload());
  }

  decideReplenishment(item: Reposicion, approve: boolean): void {
    const request = approve ? this.api.aprobarReposicion(item.id, item.version) : this.api.rechazarReposicion(item.id, item.version);
    this.command.run(request, approve ? this.ui.APPROVED : this.ui.REJECTED, () => this.reload());
  }

  confirm(values: DataValues): void {
    const done = () => {
      this.visible.set(false);
      this.submission.reset();
      this.reload();
    };
    const key = this.submission.keyFor([this.action(), values]);
    if (this.action() === 'voucher') this.command.run(this.api.registrarVale(this.id, values, key), this.ui.DONE, done);
    else if (this.action() === 'replenish') {
      this.command.run(this.api.reponer(this.id, values['cuentaId'] as number, key), this.ui.DONE, done);
    } else {
      this.command.run(this.api.rechazarVale(this.target!.id, this.target!.version, values['motivo'] as string), this.ui.REJECTED, done);
    }
  }
}
