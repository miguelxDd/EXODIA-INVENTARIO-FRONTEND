import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { TESORERIA_UI } from '@core/constants';
import { CuentaFinanciera, TipoCuentaFinanciera } from '@core/models';
import { TesoreriaService } from '@core/services';
import { FundsLookup } from '@core/services/funds-lookup.service';
import { injectCommand } from '@core/utils/command';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { secondSignatureText } from '@core/utils/second-signature';

@Component({
  selector: 'app-cuentas-tesoreria-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, FundsLookup],
  imports: [ButtonModule, TableModule, TagModule, ToastModule, DataDialogComponent, LoadErrorComponent, RequiereDeshabilitarDirective,
    UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ ui.ACCOUNTS.TITLE }}</h1><p>{{ ui.ACCOUNTS.SUBTITLE }}</p></div>
      <div class="actions">
        <p-button appRequiereDeshabilitar="tesoreria.cuenta.gestionar" [label]="ui.ACCOUNTS.POLICY" icon="pi pi-sliders-h"
          severity="secondary" [outlined]="true" (onClick)="openPolicy()" />
        <p-button appRequiereDeshabilitar="tesoreria.cuenta.gestionar" [label]="ui.ACCOUNTS.NEW" icon="pi pi-plus" (onClick)="openAccount(null)" />
      </div>
    </div>
    @if (balance(); as b) {
      <dl class="facts surface-panel" aria-live="polite">
        <div><dt>{{ ui.ACCOUNTS.BALANCE_OF(balanceName()) }}</dt><dd>{{ b.saldo | usd }}</dd></div>
        <div><dt>{{ ui.ACCOUNTS.PENDING_OUT }}</dt><dd>{{ b.salidasPendientes | usd }}</dd></div>
        <div><dt>{{ ui.ACCOUNTS.AVAILABLE }}</dt><dd><strong>{{ b.disponible | usd }}</strong></dd></div>
        <div><dt>{{ ui.ACCOUNTS.IN_TRANSIT }}</dt><dd>{{ b.enTransitoPorRecibir | usd }}</dd></div>
      </dl>
    }
    @if (command.error() && !visible()) { <app-load-error [message]="command.error()" (retry)="command.clear()" /> }
    <div class="surface-panel">
      @if (error()) {
        <app-load-error [message]="error()" (retry)="resource.reload()" />
      } @else {
        <p-table [value]="rows()" [loading]="resource.isLoading()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.ACCOUNT }}</th><th>{{ ui.TYPE }}</th><th>{{ ui.BANK }}</th><th class="num">{{ ui.BALANCE }}</th>
              <th>{{ ui.STATE }}</th><th><span class="sr-only">{{ ui.ACTIONS }}</span></th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ row.codigo }} · {{ row.nombre }}</td>
              <td>{{ typeName(row.tipo) }}</td>
              <td>{{ row.banco }} @if (row.ultimosDigitos) { <span class="muted">···· {{ row.ultimosDigitos }}</span> }</td>
              <td class="num">{{ row.saldo | usd }}</td>
              <td><p-tag [value]="row.activa ? ui.ACTIVE : ui.INACTIVE" [severity]="row.activa ? 'success' : 'secondary'" /></td>
              <td><div class="cell-actions">
                <p-button icon="pi pi-eye" [text]="true" severity="secondary" [ariaLabel]="ui.ACCOUNTS.DETAIL(row.codigo)" (onClick)="showBalance(row)" />
                <p-button appRequiereDeshabilitar="tesoreria.cuenta.gestionar" icon="pi pi-pencil" [text]="true" severity="secondary"
                  [ariaLabel]="ui.ACCOUNTS.EDIT(row.codigo)" (onClick)="openAccount(row)" />
              </div></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="6" class="empty">{{ ui.ACCOUNTS.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </div>
    <app-data-dialog [(visible)]="visible" [heading]="heading()" [confirmLabel]="ui.SAVE" [fields]="fields()"
      [help]="mode() === 'policy' ? policyHelp() : ''" [busy]="command.busy()" [failure]="command.failure()" [error]="command.error()" (confirmed)="save($event)" />
  `,
})
export class CuentasTesoreriaPageComponent {
  private readonly api = inject(TesoreriaService);
  private readonly funds = inject(FundsLookup);
  private readonly submission = new IdempotentSubmission();

  readonly ui = TESORERIA_UI;
  readonly policyHelp = secondSignatureText(this.ui.ACCOUNTS.POLICY_HELP, this.ui.ACCOUNTS.POLICY_HELP_EXEMPT);
  readonly command = injectCommand();
  readonly visible = signal(false);
  readonly mode = signal<'account' | 'policy'>('account');
  private readonly editing = signal<CuentaFinanciera | null>(null);
  private readonly policy = signal<{ montoAprobacion: number; cerradoHasta?: string | null } | null>(null);
  private readonly balanceId = signal<number | undefined>(undefined);
  readonly resource = rxResource({ stream: () => this.api.cuentas() });
  private readonly balanceResource = rxResource({ params: () => this.balanceId(), stream: ({ params }) => this.api.saldo(params) });
  readonly rows = computed(() => this.resource.hasValue() ? this.resource.value() : []);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));
  readonly balance = computed(() => this.balanceResource.hasValue() ? this.balanceResource.value() : null);
  readonly balanceName = computed(() => this.rows().find(a => a.id === this.balanceId())?.codigo ?? '');
  readonly heading = computed(() => {
    const account = this.editing();
    if (this.mode() === 'policy') return this.ui.ACCOUNTS.POLICY;
    return account ? this.ui.ACCOUNTS.EDIT(account.codigo) : this.ui.ACCOUNTS.NEW;
  });
  readonly fields = computed<DataField[]>(() => {
    if (this.mode() === 'policy') {
      const closed = this.policy()?.cerradoHasta;
      return [
        { key: 'montoAprobacion', label: this.ui.ACCOUNTS.THRESHOLD, type: 'money', required: true, min: 0, value: this.policy()?.montoAprobacion },
        { key: 'cerradoHasta', label: this.ui.ACCOUNTS.CLOSED_UNTIL, type: 'date', value: closed ? new Date(`${closed}T00:00:00`) : null },
      ];
    }
    const a = this.editing();
    return [
      ...(a ? [] : [
        { key: 'codigo', label: this.ui.CODE, type: 'text' as const, required: true, maxLength: 20, pattern: /^[A-Za-z0-9._-]+$/ },
        { key: 'tipo', label: this.ui.TYPE, type: 'select' as const, required: true, value: 'BANCO',
          options: Object.entries(this.ui.ACCOUNTS.TYPES).map(([value, label]) => ({ value, label })) },
      ]),
      { key: 'nombre', label: this.ui.NAME, type: 'text', required: true, maxLength: 120, value: a?.nombre },
      { key: 'banco', label: this.ui.BANK, type: 'text', maxLength: 120, value: a?.banco ?? '' },
      { key: 'ultimosDigitos', label: this.ui.DIGITS, type: 'text', maxLength: 4, pattern: /^\d{4}$/, value: a?.ultimosDigitos ?? '' },
      { key: 'sucursalId', label: this.ui.BRANCH, type: 'select', options: this.funds.branches(), value: a?.sucursalId },
      { key: 'sobregiro', label: this.ui.OVERDRAFT, type: 'money', min: 0, value: a?.sobregiro ?? 0 },
      ...(a ? [{ key: 'activa', label: this.ui.ACTIVE, type: 'checkbox' as const, value: a.activa }] : []),
    ];
  });

  typeName(type: unknown): string { return this.ui.ACCOUNTS.TYPES[type as TipoCuentaFinanciera]; }

  showBalance(account: CuentaFinanciera): void { this.balanceId.set(account.id); }

  openAccount(account: CuentaFinanciera | null): void {
    this.mode.set('account');
    this.editing.set(account);
    this.command.clear();
    this.funds.loadRegisters();
    this.visible.set(true);
  }

  openPolicy(): void {
    this.command.run(this.api.politica(), '', policy => {
      this.policy.set(policy);
      this.mode.set('policy');
      this.visible.set(true);
    });
  }

  save(values: DataValues): void {
    const done = () => {
      this.visible.set(false);
      this.submission.reset();
      this.resource.reload();
    };
    if (this.mode() === 'policy') {
      this.command.run(this.api.guardarPolitica({ montoAprobacion: values['montoAprobacion'] as number,
        cerradoHasta: values['cerradoHasta'] as string | null }), this.ui.SAVED, done);
      return;
    }
    const common = {
      nombre: values['nombre'] as string, banco: values['banco'] as string | null,
      ultimosDigitos: values['ultimosDigitos'] as string | null, sucursalId: (values['sucursalId'] as number | null) ?? null,
      sobregiro: (values['sobregiro'] as number | null) ?? 0,
    };
    const account = this.editing();
    if (account) {
      this.command.run(this.api.actualizarCuenta(account.id, { ...common, version: account.version, activa: values['activa'] as boolean }),
        this.ui.SAVED, done);
      return;
    }
    const body = { ...common, codigo: values['codigo'] as string, tipo: values['tipo'] as TipoCuentaFinanciera };
    this.command.run(this.api.crearCuenta(body, this.submission.keyFor(body)), this.ui.DONE, done);
  }
}
