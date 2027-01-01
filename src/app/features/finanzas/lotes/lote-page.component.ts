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
import { LOTES_UI, PAGOS_UI } from '@core/constants';
import { FormaPago } from '@core/models';
import { CuentaPorPagarService, SessionService } from '@core/services';
import { FundsLookup } from '@core/services/funds-lookup.service';
import { injectCommand } from '@core/utils/command';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDayPipe } from '@shared/pipes/iso-day.pipe';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { businessNow } from '@core/utils/business-date';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';

type Dialog = 'cancel' | 'execute';

@Component({
  selector: 'app-lote-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, FundsLookup],
  imports: [ApprovalNoteComponent, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, TableModule, TagModule, ToastModule, DataDialogComponent,
    LoadErrorComponent, UsuarioNombreComponent, RequiereDirective, RequiereDeshabilitarDirective, IsoDayPipe, UsdPipe],
  styleUrl: '../../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ ui.DETAIL_TITLE(lot()?.numero ?? '') }}
          @if (lot(); as l) { <p-tag [value]="ui.STATES[l.estado]" [severity]="ui.SEVERITY[l.estado]" /> }
        </h1>
      </div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/finanzas/lotes-pago" />
    </div>
    @if (error()) {
      <app-load-error [message]="error()" (retry)="resource.reload()" />
    } @else if (lot(); as l) {
      @if (command.error() && !visible()) { <p-message severity="error" role="alert" [text]="command.error()" /> }
      @if (l.estado === 'PENDIENTE' && own()) { <p-message severity="info" [text]="ui.OWN" /> }
      <div class="actions surface-panel">
        @if (l.estado === 'PENDIENTE' && !own()) {
          <p-button appRequiereDeshabilitar="finanzas.lote.aprobar" [label]="ui.APPROVE" icon="pi pi-check" [loading]="command.busy()"
            (onClick)="approve()" />
        }
        @if (l.estado === 'APROBADO') {
          <p-button *appRequiere="'finanzas.pago.registrar'" [label]="ui.EXECUTE" icon="pi pi-send" (onClick)="open('execute')" />
        }
        @if (l.estado === 'PENDIENTE' || l.estado === 'APROBADO') {
          <p-button *appRequiere="'finanzas.lote.preparar'" [label]="ui.CANCEL" icon="pi pi-times" severity="danger" [outlined]="true"
            (onClick)="open('cancel')" />
        }
      </div>
      <dl class="facts surface-panel">
        <div><dt>{{ ui.DESCRIPTION }}</dt><dd>{{ l.descripcion }}</dd></div>
        <div><dt>{{ ui.PLANNED }}</dt><dd>{{ l.fechaPrevista | isoDay }}</dd></div>
        <div><dt>{{ ui.TOTAL }}</dt><dd><strong>{{ l.total | usd }}</strong></dd></div>
        @if (l.creadoPor) { <div><dt>{{ ui.CREATED_BY }}</dt><dd><app-usuario-nombre [id]="l.creadoPor" /></dd></div> }
        @if (l.aprobadoPor) { <div><dt>{{ ui.APPROVED_BY }}</dt><dd><app-usuario-nombre [id]="l.aprobadoPor" /><app-approval-note [note]="l.notaAprobacion" /></dd></div> }
        @if (l.motivoCancelacion) { <div><dt>{{ ui.CANCEL_REASON }}</dt><dd>{{ l.motivoCancelacion }}</dd></div> }
      </dl>
      <div class="surface-panel">
      <p-table [value]="l.detalle" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr><th>{{ ui.SUPPLIER }}</th><th>{{ ui.DOCUMENT }}</th><th class="num">{{ ui.AMOUNT }}</th><th></th></tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td>{{ row.proveedorNombre }}</td>
            <td><a [routerLink]="['/finanzas/cuentas-por-pagar', row.documentoId]">{{ row.referencia }}</a></td>
            <td class="num">{{ row.importe | usd }}</td>
            <td>@if (row.pagoId) { <a [routerLink]="['/finanzas/pagos', row.pagoId]">{{ ui.PAYMENT }}</a> }</td>
          </tr>
        </ng-template>
      </p-table>
      </div>
      <app-data-dialog [(visible)]="visible" [heading]="dialog() === 'cancel' ? ui.CANCEL : ui.EXECUTE"
        [help]="dialog() === 'cancel' ? ui.CANCEL_HELP : ui.EXECUTE_HELP" [danger]="dialog() === 'cancel'"
        [confirmLabel]="dialog() === 'cancel' ? ui.CANCEL : ui.EXECUTE" [fields]="fields()" [busy]="command.busy()"
        [failure]="command.failure()" [error]="command.error() || funds.error()" (confirmed)="confirm($event)" />
    } @else {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    }
  `,
})
export class LotePageComponent {
  private readonly api = inject(CuentaPorPagarService);
  private readonly session = inject(SessionService);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  readonly funds = inject(FundsLookup);
  readonly ui = LOTES_UI;
  readonly command = injectCommand();
  readonly visible = signal(false);
  readonly dialog = signal<Dialog>('cancel');
  readonly resource = rxResource({ stream: () => this.api.lote(this.id) });
  readonly lot = computed(() => this.resource.hasValue() ? this.resource.value() : null);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));
  readonly own = computed(() => !this.session.sinSegundaFirma() && this.lot()?.creadoPor === this.session.userId());
  readonly fields = computed<DataField[]>(() => this.dialog() === 'cancel'
    ? [{ key: 'motivo', label: this.ui.CANCEL_REASON, type: 'textarea', required: true }]
    : [
      { key: 'fecha', label: this.ui.DATE, type: 'date', required: true, value: businessNow() },
      { key: 'formaPago', label: this.ui.METHOD, type: 'select', required: true, value: 'TRANSFERENCIA', options: PAGOS_UI.METHODS },
      { key: 'referenciaBancaria', label: this.ui.REFERENCE, type: 'text', maxLength: 80 },
      { key: 'cuentaFinancieraId', label: this.ui.ACCOUNT, type: 'select', options: this.funds.accountOptions() },
    ]);

  approve(): void {
    this.command.run(this.api.aprobarLote(this.id, this.lot()!.version), this.ui.APPROVED_OK, () => this.resource.reload());
  }

  open(dialog: Dialog): void {
    this.dialog.set(dialog);
    this.command.clear();
    if (dialog === 'execute') this.funds.loadAccounts();
    this.visible.set(true);
  }

  confirm(values: DataValues): void {
    const lot = this.lot()!;
    const done = () => {
      this.visible.set(false);
      this.resource.reload();
    };
    if (this.dialog() === 'cancel') {
      this.command.run(this.api.cancelarLote(this.id, lot.version, values['motivo'] as string), this.ui.CANCELLED_OK, done);
      return;
    }
    this.command.run(this.api.ejecutarLote(this.id, {
      version: lot.version, fecha: values['fecha'] as string, formaPago: values['formaPago'] as FormaPago,
      referenciaBancaria: values['referenciaBancaria'] as string | null,
      cuentaFinancieraId: (values['cuentaFinancieraId'] as number | null) ?? null,
    }), this.ui.EXECUTED_OK, done);
  }
}
