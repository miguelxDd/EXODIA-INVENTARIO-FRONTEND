import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { CAJAS_UI } from '@core/constants';
import { CajaService, SessionService } from '@core/services';
import { FundsLookup } from '@core/services/funds-lookup.service';
import { injectCommand } from '@core/utils/command';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { cashOutFields } from './cash-fields';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';

@Component({
  selector: 'app-turno-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, FundsLookup],
  imports: [ApprovalNoteComponent, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, TableModule, TagModule, ToastModule, DataDialogComponent,
    LoadErrorComponent, UsuarioNombreComponent, RequiereDirective, RequiereDeshabilitarDirective, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ ui.SHIFTS.DETAIL(shift()?.numero ?? '') }}</h1></div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/cajas/turnos" />
    </div>
    @if (command.error() && !visible()) { <p-message severity="error" role="alert" [text]="command.error()" /> }
    @if (error()) {
      <app-load-error [message]="error()" (retry)="reload()" />
    } @else if (shift(); as t) {
      <div class="surface-panel">
        <dl class="facts">
          <div><dt>{{ ui.SHIFT.REGISTER }}</dt><dd>{{ t.puntoVentaCodigo }} · {{ t.puntoVentaNombre }}</dd></div>
          <div><dt>{{ ui.SHIFTS.CASHIER }}</dt><dd><app-usuario-nombre [id]="t.cajeroId" /></dd></div>
          <div><dt>{{ ui.STATE }}</dt><dd><p-tag [value]="ui.SHIFTS.STATES[t.estado]" [severity]="t.estado === 'CERRADO' ? 'success' : 'warn'" /><app-approval-note [note]="t.notaAprobacion" /></dd></div>
          <div><dt>{{ ui.SHIFT.FUND }}</dt><dd>{{ t.fondoInicial | usd }}</dd></div>
          @if (t.contado !== null && t.contado !== undefined) {
            <div><dt>{{ ui.SHIFTS.COUNTED }}</dt><dd>{{ t.contado | usd }}</dd></div>
            <div><dt>{{ ui.SHIFTS.EXPECTED }}</dt><dd>{{ t.esperado | usd }}</dd></div>
            <div><dt>{{ ui.SHIFTS.DIFFERENCE }}</dt><dd><strong>{{ t.diferencia | usd }}</strong></dd></div>
          }
          @if (t.motivoDiferencia) { <div><dt>{{ ui.SHIFTS.DIFFERENCE_REASON }}</dt><dd>{{ t.motivoDiferencia }}</dd></div> }
        </dl>
        @if (t.estado === 'ABIERTO') {
          <div class="actions">
            <p-button *appRequiere="'tesoreria.efectivo.retirar'" [label]="ui.SHIFT.WITHDRAW" icon="pi pi-arrow-up"
              severity="secondary" [outlined]="true" (onClick)="openCashOut('withdraw')" />
            <p-button *appRequiere="'tesoreria.efectivo.retirar'" [label]="ui.SHIFT.DEPOSIT" icon="pi pi-building-columns"
              severity="secondary" [outlined]="true" (onClick)="openCashOut('deposit')" />
          </div>
        }
        @if (t.estado === 'EN_APROBACION') {
          @if (t.cajeroId === blockedAuthor()) {
            <p-message severity="info" [text]="ui.OWN" />
          } @else {
            <div class="actions">
              <p-button appRequiereDeshabilitar="tesoreria.arqueo.aprobar" [label]="ui.APPROVE" icon="pi pi-check" (onClick)="visible.set(true)" />
              <p-button appRequiereDeshabilitar="tesoreria.arqueo.aprobar" [label]="ui.REJECT" icon="pi pi-times" severity="danger"
                [outlined]="true" [loading]="command.busy()" (onClick)="reject()" />
            </div>
          }
        }
      </div>
      <section class="surface-panel" aria-labelledby="mov">
        <h2 id="mov">{{ ui.SHIFTS.MOVEMENTS }}</h2>
        <p-table [value]="movements()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header><tr><th>{{ ui.DATE }}</th><th>{{ ui.CONCEPT }}</th><th>{{ ui.SHIFT.METHOD }}</th>
            <th class="num">{{ ui.AMOUNT }}</th></tr></ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ time(row.creadoEn) }}</td>
              <td class="wrap">{{ row.concepto }} <span class="muted">{{ row.documento }}</span></td>
              <td>{{ method(row.medio) }}</td>
              <td class="num">{{ (row.sentido === 'SALIDA' ? -row.importe : row.importe) | usd }}</td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="4" class="empty">{{ ui.SHIFTS.NO_MOVEMENTS }}</td></tr></ng-template>
        </p-table>
      </section>
      <section class="surface-panel" aria-labelledby="arq">
        <h2 id="arq">{{ ui.SHIFTS.COUNTS }}</h2>
        <p-table [value]="counts()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header><tr><th>{{ ui.DATE }}</th><th class="num">{{ ui.SHIFTS.COUNTED }}</th>
            <th class="num">{{ ui.SHIFTS.EXPECTED }}</th><th class="num">{{ ui.SHIFTS.DIFFERENCE }}</th></tr></ng-template>
          <ng-template #body let-row>
            <tr><td>{{ time(row.creadoEn) }}</td><td class="num">{{ row.contado | usd }}</td><td class="num">{{ row.esperado | usd }}</td>
              <td class="num">{{ row.diferencia | usd }}</td></tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="4" class="empty">{{ ui.SHIFTS.NO_COUNTS }}</td></tr></ng-template>
        </p-table>
      </section>
      <app-data-dialog [(visible)]="visible" [heading]="ui.APPROVE" [confirmLabel]="ui.APPROVE" [fields]="fields" [busy]="command.busy()"
        [failure]="command.failure()" (confirmed)="approve($event)" />
      <app-data-dialog [(visible)]="cashOutVisible" [heading]="cashOutLabel()" [confirmLabel]="cashOutLabel()" [fields]="cashOutFields()"
        [busy]="command.busy()" [failure]="command.failure()" [error]="funds.error()" (confirmed)="cashOut($event)" />
    } @else {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    }
  `,
})
export class TurnoPageComponent {
  private readonly api = inject(CajaService);
  private readonly session = inject(SessionService);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  private readonly submission = new IdempotentSubmission();

  readonly funds = inject(FundsLookup);
  readonly ui = CAJAS_UI;
  readonly command = injectCommand();
  readonly visible = signal(false);
  readonly cashOutVisible = signal(false);
  readonly cashOutAction = signal<'withdraw' | 'deposit'>('withdraw');
  readonly cashOutLabel = computed(() => this.cashOutAction() === 'withdraw' ? this.ui.SHIFT.WITHDRAW : this.ui.SHIFT.DEPOSIT);
  readonly cashOutFields = computed(() => cashOutFields(this.cashOutAction(), this.funds));
  /** Whose records this person cannot decide on; nobody's for an exempt administrator. */
  readonly blockedAuthor = computed(() => this.session.sinSegundaFirma() ? -1 : this.session.userId());
  readonly fields: DataField[] = [{ key: 'motivo', label: CAJAS_UI.SHIFTS.DIFFERENCE_REASON, type: 'textarea', required: true }];
  readonly resource = rxResource({ stream: () => this.api.turno(this.id) });
  private readonly movementsResource = rxResource({ stream: () => this.api.movimientos(this.id) });
  private readonly countsResource = rxResource({ stream: () => this.api.arqueos(this.id) });
  readonly shift = computed(() => this.resource.hasValue() ? this.resource.value() : null);
  readonly movements = computed(() => this.movementsResource.hasValue() ? this.movementsResource.value() : []);
  readonly counts = computed(() => this.countsResource.hasValue() ? this.countsResource.value() : []);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));

  openCashOut(action: 'withdraw' | 'deposit'): void {
    this.cashOutAction.set(action);
    this.command.clear();
    this.funds.loadAvailableAccounts();
    this.cashOutVisible.set(true);
  }

  cashOut(values: DataValues): void {
    const action = this.cashOutAction();
    const key = this.submission.keyFor([action, values]);
    const request = action === 'withdraw' ? this.api.retiro(this.id, values, key) : this.api.deposito(this.id, values, key);
    this.command.run(request, this.ui.DONE, () => {
      this.cashOutVisible.set(false);
      this.submission.reset();
      this.reload();
    });
  }

  method(value: unknown): string { return this.ui.SHIFT.METHODS[value as 'EFECTIVO']; }

  time(value: string): string {
    return new Date(value).toLocaleString('es-SV', { dateStyle: 'short', timeStyle: 'short' });
  }

  reload(): void {
    this.resource.reload();
    this.movementsResource.reload();
    this.countsResource.reload();
  }

  approve(values: DataValues): void {
    this.command.run(this.api.aprobarArqueo(this.id, this.shift()!.version, values['motivo'] as string), this.ui.APPROVED, () => {
      this.visible.set(false);
      this.reload();
    });
  }

  reject(): void {
    this.command.run(this.api.rechazarArqueo(this.id, this.shift()!.version), this.ui.REJECTED, () => this.reload());
  }
}
