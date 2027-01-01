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
import { GASTOS_UI, PAGOS_UI } from '@core/constants';
import { ConceptoGasto, FormaPago } from '@core/models';
import { GastoService, SessionService } from '@core/services';
import { FundsLookup } from '@core/services/funds-lookup.service';
import { injectCommand } from '@core/utils/command';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { IsoDayPipe } from '@shared/pipes/iso-day.pipe';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';

type Dialog = 'approve' | 'reject' | 'void' | 'reimburse';

@Component({
  selector: 'app-rendicion-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, FundsLookup],
  imports: [ApprovalNoteComponent, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, TableModule, TagModule, ToastModule, DataDialogComponent,
    LoadErrorComponent, RequiereDirective, RequiereDeshabilitarDirective, IsoDayPipe, UsdPipe],
  styleUrl: '../../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ ui.REPORT_TITLE(report()?.numero ?? '') }}
          @if (report(); as r) { <p-tag [value]="ui.REPORT_STATES[r.estado]" [severity]="ui.SEVERITY[r.estado]" /> }
        </h1>
      </div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/finanzas/gastos" />
    </div>
    @if (error()) {
      <app-load-error [message]="error()" (retry)="resource.reload()" />
    } @else if (report(); as r) {
      @if (own() && (r.estado === 'ENVIADA' || r.estado === 'APROBADA')) { <p-message severity="info" [text]="ui.OWN" /> }
      <div class="actions surface-panel">
        @if (r.estado === 'ENVIADA' && !own()) {
          <p-button appRequiereDeshabilitar="finanzas.gasto.aprobar" [label]="ui.APPROVE" icon="pi pi-check" (onClick)="open('approve')" />
          <p-button appRequiereDeshabilitar="finanzas.gasto.aprobar" [label]="ui.REJECT" icon="pi pi-times" severity="danger"
            [outlined]="true" (onClick)="open('reject')" />
        }
        @if (r.estado === 'APROBADA' && !own()) {
          <p-button *appRequiere="'finanzas.gasto.pagar'" [label]="ui.REIMBURSE" icon="pi pi-send" (onClick)="open('reimburse')" />
        }
        @if (r.estado === 'APROBADA' || (r.estado === 'LIQUIDADA' && r.porReembolsar === 0)) {
          <p-button appRequiereDeshabilitar="finanzas.gasto.aprobar" [label]="ui.VOID" icon="pi pi-ban" severity="secondary"
            [outlined]="true" (onClick)="open('void')" />
        }
      </div>
      <dl class="facts surface-panel">
        <div><dt>{{ ui.EMPLOYEE }}</dt><dd>{{ r.empleadoNombre }}</dd></div>
        <div><dt>{{ ui.DATE }}</dt><dd>{{ r.fecha | isoDay }}</dd></div>
        @if (r.sucursalId) { <div><dt>{{ ui.BRANCH }}</dt><dd>{{ funds.branchName(r.sucursalId) }}</dd></div> }
        @if (r.anticipoId) {
          <div><dt>{{ ui.ADVANCE }}</dt><dd><a [routerLink]="['/finanzas/gastos/anticipos', r.anticipoId]">
            {{ advanceNumber() || ui.ADVANCE }}</a></dd></div>
        }
        <div><dt>{{ ui.DETAIL }}</dt><dd>{{ r.descripcion }}</dd></div>
        <div><dt>{{ ui.PAID }}</dt><dd>{{ r.pagado | usd }}</dd></div>
        <div><dt>{{ ui.APPLIED_ADVANCE }}</dt><dd>{{ r.aplicado | usd }}</dd></div>
        <div><dt>{{ ui.TO_REIMBURSE }}</dt><dd><strong>{{ r.porReembolsar | usd }}</strong></dd></div>
        @if (r.motivoDecision) { <div><dt>{{ ui.DECISION_NOTE }}</dt><dd>{{ r.motivoDecision }}</dd></div> }
      </dl>
      <app-approval-note [note]="r.notaAprobacion" />
      <section class="surface-panel" aria-labelledby="comprobantes">
        <h2 id="comprobantes">{{ ui.VOUCHERS }}</h2>
        <p-table [value]="r.comprobantes" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>{{ ui.DATE }}</th><th>{{ ui.DOC_NUMBER }}</th><th>{{ ui.SUPPLIER_NAME }}</th><th>{{ ui.CONCEPT }}</th>
              <th class="num">{{ ui.NET }}</th><th class="num">{{ ui.VAT }}</th><th class="num">{{ ui.WITHHELD }}</th>
            </tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ row.fecha | isoDay }}</td>
              <td class="wrap">{{ row.tipoDte }} · {{ row.numeroDocumento }}</td>
              <td>{{ row.proveedorNombre }}<span class="muted">{{ row.proveedorDocumento }}</span></td>
              <td>{{ concept(row.concepto) }}<span class="muted">{{ row.descripcion }}</span></td>
              <td class="num">{{ row.neto | usd }}</td>
              <td class="num">{{ row.iva | usd }}</td>
              <td class="num">{{ row.rentaRetenida | usd }}</td>
            </tr>
          </ng-template>
        </p-table>
      </section>
      <app-data-dialog [(visible)]="visible" [heading]="label()" [confirmLabel]="label()" [fields]="fields()"
        [danger]="dialog() === 'reject' || dialog() === 'void'" [busy]="command.busy()" [failure]="command.failure()" [error]="command.error() || funds.error()"
        (confirmed)="confirm($event)" />
    } @else {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    }
  `,
})
export class RendicionPageComponent {
  private readonly api = inject(GastoService);
  private readonly session = inject(SessionService);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  readonly funds = inject(FundsLookup);
  readonly ui = GASTOS_UI;
  readonly command = injectCommand();
  readonly visible = signal(false);
  readonly dialog = signal<Dialog>('approve');
  readonly resource = rxResource({ stream: () => this.api.rendicion(this.id) });
  readonly report = computed(() => this.resource.hasValue() ? this.resource.value() : null);
  private readonly advance = rxResource({
    params: () => this.report()?.anticipoId ?? undefined,
    stream: ({ params }) => this.api.anticipo(params),
  });
  readonly advanceNumber = computed(() => this.advance.hasValue() ? this.advance.value().numero : '');
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));
  readonly own = computed(() => !this.session.sinSegundaFirma() && this.report()?.empleadoId === this.session.userId());
  readonly label = computed(() => ({ approve: this.ui.APPROVE, reject: this.ui.REJECT, void: this.ui.VOID,
    reimburse: this.ui.REIMBURSE })[this.dialog()]);
  readonly fields = computed<DataField[]>(() => {
    switch (this.dialog()) {
      case 'approve': return [{ key: 'motivo', label: this.ui.DECISION_NOTE, type: 'textarea' }];
      case 'reimburse': return [
        { key: 'formaPago', label: this.ui.METHOD, type: 'select', required: true, value: 'TRANSFERENCIA', options: PAGOS_UI.METHODS },
        { key: 'cuentaFinancieraId', label: this.ui.ACCOUNT, type: 'select', required: true, options: this.funds.accountOptions() },
      ];
      default: return [{ key: 'motivo', label: this.ui.REASON, type: 'textarea', required: true }];
    }
  });

  constructor() {
    this.funds.loadRegisters();
  }

  concept(value: unknown): string { return this.ui.CONCEPTS[value as ConceptoGasto]; }

  open(dialog: Dialog): void {
    this.dialog.set(dialog);
    this.command.clear();
    if (dialog === 'reimburse') this.funds.loadAccounts();
    this.visible.set(true);
  }

  confirm(values: DataValues): void {
    const version = this.report()!.version;
    const done = () => {
      this.visible.set(false);
      this.resource.reload();
    };
    const note = (values['motivo'] as string | null) ?? null;
    switch (this.dialog()) {
      case 'approve': this.command.run(this.api.decidirRendicion(this.id, version, true, note), this.ui.APPROVED, done); break;
      case 'reject': this.command.run(this.api.decidirRendicion(this.id, version, false, note), this.ui.REJECTED, done); break;
      case 'void': this.command.run(this.api.anularRendicion(this.id, version, note!), this.ui.VOIDED, done); break;
      default: this.command.run(this.api.reembolsar(this.id, {
        version, formaPago: values['formaPago'] as FormaPago, cuentaFinancieraId: values['cuentaFinancieraId'] as number,
      }), this.ui.DONE, done);
    }
  }
}
