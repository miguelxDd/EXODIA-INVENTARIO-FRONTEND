import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { RECAUDACION_UI } from '@core/constants';
import { CuentaProveedor, TipoCuentaFinanciera } from '@core/models';
import { RecaudacionService } from '@core/services';
import { FundsLookup } from '@core/services/funds-lookup.service';
import { injectCommand } from '@core/utils/command';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';

@Component({
  selector: 'app-cuentas-proveedor-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, FundsLookup],
  imports: [ButtonModule, TableModule, TagModule, ToastModule, DataDialogComponent, LoadErrorComponent, RequiereDeshabilitarDirective],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ ui.ACCOUNTS.TITLE }}</h1><p>{{ ui.ACCOUNTS.SUBTITLE }}</p></div>
      <p-button appRequiereDeshabilitar="pagos.cuenta.gestionar" [label]="ui.ACCOUNTS.NEW" icon="pi pi-plus" (onClick)="open(null)" />
    </div>
    <div class="surface-panel">
      @if (error()) {
        <app-load-error [message]="error()" (retry)="resource.reload()" />
      } @else {
        <p-table [value]="rows()" [loading]="resource.isLoading()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.NAME }}</th><th>{{ ui.ACCOUNTS.ACQUIRER }}</th><th>{{ ui.ACCOUNTS.BANK }}</th><th>{{ ui.STATE }}</th>
              <th><span class="sr-only">{{ ui.ACTIONS }}</span></th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ row.codigo }} · {{ row.nombre }}<span class="muted">{{ providerName(row.proveedor) }}</span></td>
              <td>{{ funds.accountName(row.cuentaAdquirenteId) }}</td>
              <td>{{ funds.accountName(row.cuentaBancoId) }}</td>
              <td><p-tag [value]="row.activa ? ui.ACCOUNTS.ACTIVE : ui.ACCOUNTS.INACTIVE" [severity]="row.activa ? 'success' : 'secondary'" /></td>
              <td><div class="cell-actions">
                <p-button appRequiereDeshabilitar="pagos.cuenta.gestionar" icon="pi pi-pencil" severity="secondary" [text]="true"
                  [ariaLabel]="ui.ACCOUNTS.EDIT + ' ' + row.codigo" (onClick)="open(row)" />
              </div></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="5" class="empty">{{ ui.ACCOUNTS.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </div>
    <app-data-dialog [(visible)]="visible" [heading]="editing() ? ui.ACCOUNTS.EDIT : ui.ACCOUNTS.NEW" [confirmLabel]="ui.ACCOUNTS.SAVE"
      [fields]="fields()" [busy]="command.busy()" [failure]="command.failure()" [error]="funds.error()" (confirmed)="save($event)" />
  `,
})
export class CuentasProveedorPageComponent {
  private readonly api = inject(RecaudacionService);
  private readonly submission = new IdempotentSubmission();

  readonly funds = inject(FundsLookup);
  readonly ui = RECAUDACION_UI;
  providerName(code: unknown): string { return this.ui.ACCOUNTS.PROVIDERS[code as string] ?? String(code); }
  readonly command = injectCommand();
  readonly visible = signal(false);
  readonly editing = signal<CuentaProveedor | null>(null);
  readonly resource = rxResource({ stream: () => this.api.cuentas() });
  readonly rows = computed(() => this.resource.hasValue() ? this.resource.value() : []);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));
  readonly fields = computed<DataField[]>(() => {
    const account = this.editing();
    const of = (type: TipoCuentaFinanciera) => this.funds.accounts().filter(a => a.activa && a.tipo === type)
      .map(a => ({ value: a.id, label: `${a.codigo} · ${a.nombre}` }));
    return [
      { key: 'codigo', label: this.ui.CODE, type: 'text', required: true, maxLength: 20, pattern: /^[A-Za-z0-9-]{1,20}$/,
        value: account?.codigo },
      { key: 'nombre', label: this.ui.NAME, type: 'text', required: true, maxLength: 120, value: account?.nombre },
      { key: 'cuentaAdquirenteId', label: this.ui.ACCOUNTS.ACQUIRER, type: 'select', required: true, options: of('ADQUIRENTE'),
        value: account?.cuentaAdquirenteId },
      { key: 'cuentaBancoId', label: this.ui.ACCOUNTS.BANK, type: 'select', required: true, options: of('BANCO'),
        value: account?.cuentaBancoId },
      ...(account ? [{ key: 'activa', label: this.ui.ACCOUNTS.ACTIVE, type: 'checkbox' as const, value: account.activa }] : []),
    ];
  });

  constructor() {
    this.funds.loadAccounts();
  }

  open(account: CuentaProveedor | null): void {
    this.editing.set(account);
    this.command.clear();
    this.visible.set(true);
  }

  save(values: DataValues): void {
    const account = this.editing();
    const request = account ? this.api.actualizarCuenta(account.id, values)
      : this.api.crearCuenta(values, this.submission.keyFor(values));
    this.command.run(request, this.ui.DONE, () => {
      this.submission.reset();
      this.visible.set(false);
      this.resource.reload();
    });
  }
}
