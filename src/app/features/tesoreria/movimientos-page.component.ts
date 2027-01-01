import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { TESORERIA_UI } from '@core/constants';
import { EstadoMovimiento, MovimientoTesoreria } from '@core/models';
import { SessionService, TesoreriaService } from '@core/services';
import { FundsLookup } from '@core/services/funds-lookup.service';
import { injectCommand } from '@core/utils/command';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { IsoDayPipe } from '@shared/pipes/iso-day.pipe';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { businessNow } from '@core/utils/business-date';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';

type Action = 'new' | 'reject' | 'revert';

@Component({
  selector: 'app-movimientos-tesoreria-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, FundsLookup],
  imports: [ApprovalNoteComponent, ReactiveFormsModule, ButtonModule, SelectModule, TableModule, TagModule, ToastModule, DataDialogComponent,
    LoadErrorComponent, RequiereDeshabilitarDirective, IsoDayPipe, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ ui.MOVEMENTS.TITLE }}</h1><p>{{ ui.MOVEMENTS.SUBTITLE }}</p></div>
      <p-button appRequiereDeshabilitar="tesoreria.movimiento.registrar" [label]="ui.MOVEMENTS.NEW" icon="pi pi-plus" (onClick)="open('new')" />
    </div>
    <div class="surface-panel">
      <div class="page-toolbar">
        <p-select [options]="accountFilterOptions()" [formControl]="account" optionLabel="label" optionValue="value" [showClear]="true"
          [filter]="true" filterBy="label" [placeholder]="ui.ALL_ACCOUNTS" [ariaLabel]="ui.ACCOUNT" appendTo="body" />
        <p-select [options]="states" [formControl]="state" optionLabel="label" optionValue="value" [showClear]="true"
          [placeholder]="ui.ALL_STATES" [ariaLabel]="ui.STATE" appendTo="body" />
      </div>
      @if (funds.error()) { <app-load-error [message]="funds.error()" (retry)="funds.loadAccounts()" /> }
      @if (command.error() && !visible()) { <app-load-error [message]="command.error()" (retry)="resource.reload(); command.clear()" /> }
      @if (error()) {
        <app-load-error [message]="error()" (retry)="resource.reload()" />
      } @else {
        <p-table [value]="rows()" [loading]="resource.isLoading()" [lazy]="true" (onLazyLoad)="page($event)" [paginator]="total() > size"
          [rows]="size" [first]="first()" [totalRecords]="total()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.NUMBER }}</th><th>{{ ui.DATE }}</th><th>{{ ui.ACCOUNT }}</th><th>{{ ui.CONCEPT }}</th>
              <th class="num">{{ ui.AMOUNT }}</th><th>{{ ui.STATE }}</th><th><span class="sr-only">{{ ui.ACTIONS }}</span></th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ row.numero }}</td>
              <td>{{ row.fecha | isoDay }}</td>
              <td>{{ funds.accountName(row.cuentaId) }}</td>
              <td class="wrap">{{ row.concepto }}
                @if (row.tercero || row.referenciaBancaria) { <span class="muted">{{ row.tercero }} {{ row.referenciaBancaria }}</span> }
                @if (row.motivoRechazo) { <span class="muted">{{ row.motivoRechazo }}</span> }
              </td>
              <td class="num">{{ (row.sentido === 'SALIDA' ? -row.importe : row.importe) | usd }}</td>
              <td><p-tag [value]="stateName(row.estado)" [severity]="severity(row.estado)" /><app-approval-note [note]="row.notaAprobacion" /></td>
              <td><div class="cell-actions">
                @if (row.estado === 'PENDIENTE_APROBACION') {
                  @if (row.registradoPor === blockedAuthor()) {
                    <span class="muted">{{ ui.OWN }}</span>
                  } @else {
                    <p-button appRequiereDeshabilitar="tesoreria.movimiento.aprobar" [label]="ui.APPROVE" size="small" (onClick)="approve(row)" />
                    <p-button appRequiereDeshabilitar="tesoreria.movimiento.aprobar" [label]="ui.REJECT" size="small" severity="danger"
                      [outlined]="true" (onClick)="open('reject', row)" />
                  }
                }
                @if (canRevert(row)) {
                  <p-button appRequiereDeshabilitar="tesoreria.movimiento.aprobar" [label]="ui.MOVEMENTS.REVERT" size="small"
                    severity="secondary" [text]="true" (onClick)="open('revert', row)" />
                }
              </div></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="7" class="empty">{{ ui.MOVEMENTS.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </div>
    <app-data-dialog [(visible)]="visible" [heading]="label()" [confirmLabel]="action() === 'new' ? ui.SAVE : label()" [fields]="fields()" [danger]="action() !== 'new'"
      [busy]="command.busy()" [failure]="command.failure()" [error]="command.error() || funds.error()" (confirmed)="confirm($event)" />
  `,
})
export class MovimientosTesoreriaPageComponent {
  private readonly api = inject(TesoreriaService);
  private readonly session = inject(SessionService);
  private readonly submission = new IdempotentSubmission();

  readonly funds = inject(FundsLookup);
  readonly ui = TESORERIA_UI;
  readonly command = injectCommand();
  readonly size = 20;
  /** Whose records this person cannot decide on; nobody's for an exempt administrator. */
  readonly blockedAuthor = computed(() => this.session.sinSegundaFirma() ? -1 : this.session.userId());
  readonly account = new FormControl<number | null>(null);
  readonly state = new FormControl<EstadoMovimiento | null>(null);
  readonly states = Object.entries(TESORERIA_UI.MOVEMENTS.STATES).map(([value, label]) => ({ value, label }));
  readonly first = signal(0);
  readonly visible = signal(false);
  readonly action = signal<Action>('new');
  private target: MovimientoTesoreria | null = null;
  private readonly accountValue = toSignal(this.account.valueChanges, { initialValue: null });
  private readonly stateValue = toSignal(this.state.valueChanges, { initialValue: null });
  readonly accountFilterOptions = computed(() => this.funds.accounts().map(a => ({ value: a.id, label: `${a.codigo} · ${a.nombre}` })));
  readonly resource = rxResource({
    params: () => ({ account: this.accountValue(), state: this.stateValue(), page: this.first() / this.size }),
    stream: ({ params }) => this.api.movimientos(params.account, params.state, params.page, this.size),
  });
  readonly rows = computed(() => this.resource.hasValue() ? this.resource.value().contenido : []);
  readonly total = computed(() => this.resource.hasValue() ? this.resource.value().total : 0);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));
  readonly label = computed(() => ({ new: this.ui.MOVEMENTS.NEW, reject: this.ui.REJECT, revert: this.ui.MOVEMENTS.REVERT })[this.action()]);
  readonly fields = computed<DataField[]>(() => this.action() !== 'new'
    ? [{ key: 'motivo', label: this.ui.REASON, type: 'textarea', required: true }]
    : [
      { key: 'cuentaId', label: this.ui.ACCOUNT, type: 'select', required: true,
        options: this.funds.accounts().filter(a => a.activa).map(a => ({ value: a.id, label: `${a.codigo} · ${a.nombre}` })) },
      { key: 'tipo', label: this.ui.TYPE, type: 'select', required: true,
        options: Object.entries(this.ui.MOVEMENTS.TYPES).map(([value, label]) => ({ value, label })) },
      { key: 'importe', label: this.ui.AMOUNT, type: 'money', required: true, min: 0.01 },
      { key: 'fecha', label: this.ui.DATE, type: 'date', required: true, value: businessNow() },
      { key: 'concepto', label: this.ui.CONCEPT, type: 'text', required: true, maxLength: 250 },
      { key: 'referenciaBancaria', label: this.ui.REFERENCE, type: 'text', maxLength: 60 },
      { key: 'tercero', label: this.ui.PARTY, type: 'text', maxLength: 250 },
    ]);

  constructor() {
    this.funds.loadAccounts();
    this.account.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.first.set(0));
    this.state.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.first.set(0));
  }

  // Only manual movements and bank adjustments are reverted here, by someone else.
  canRevert(row: MovimientoTesoreria): boolean {
    return row.estado === 'CONFIRMADO' && row.registradoPor !== this.blockedAuthor()
      && (row.tipo in this.ui.MOVEMENTS.TYPES || row.tipo === 'AJUSTE_BANCARIO');
  }

  stateName(state: unknown): string { return this.ui.MOVEMENTS.STATES[state as EstadoMovimiento]; }

  severity(state: unknown) {
    return ({ PENDIENTE_APROBACION: 'warn', CONFIRMADO: 'success', RECHAZADO: 'danger', REVERTIDO: 'secondary' } as const)[state as EstadoMovimiento];
  }

  page(event: TableLazyLoadEvent): void { this.first.set(event.first ?? 0); }

  open(action: Action, row: MovimientoTesoreria | null = null): void {
    this.action.set(action);
    this.target = row;
    this.command.clear();
    this.visible.set(true);
  }

  approve(row: MovimientoTesoreria): void {
    this.command.run(this.api.aprobarMovimiento(row.id, row.version), this.ui.APPROVED, () => this.resource.reload());
  }

  confirm(values: DataValues): void {
    const done = () => {
      this.visible.set(false);
      this.submission.reset();
      this.resource.reload();
    };
    if (this.action() === 'new') {
      this.command.run(this.api.registrarMovimiento(values, this.submission.keyFor(values)), this.ui.DONE, done);
      return;
    }
    const { id, version } = this.target!;
    const motivo = values['motivo'] as string;
    if (this.action() === 'reject') this.command.run(this.api.rechazarMovimiento(id, version, motivo), this.ui.REJECTED, done);
    else this.command.run(this.api.revertirMovimiento(id, version, motivo), this.ui.MOVEMENTS.REVERTED, done);
  }
}
