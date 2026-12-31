import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { RECAUDACION_UI } from '@core/constants';
import { RecaudacionService } from '@core/services';
import { injectCommand } from '@core/utils/command';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { IsoDatePipe } from '../compras/ordenes/iso-date.pipe';

@Component({
  selector: 'app-liquidaciones-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [IsoDatePipe, ButtonModule, TableModule, ToastModule, DataDialogComponent, LoadErrorComponent, RequiereDeshabilitarDirective, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ ui.SETTLEMENTS.TITLE }}</h1><p>{{ ui.SETTLEMENTS.SUBTITLE }}</p></div>
      <p-button appRequiereDeshabilitar="pagos.liquidacion.registrar" [label]="ui.SETTLEMENTS.NEW" icon="pi pi-plus" (onClick)="open()" />
    </div>
    <div class="surface-panel">
      @if (error()) {
        <app-load-error [message]="error()" (retry)="resource.reload()" />
      } @else {
        <p-table [value]="rows()" [loading]="resource.isLoading()" [lazy]="true" (onLazyLoad)="page($event)" [paginator]="total() > size"
          [rows]="size" [first]="first()" [totalRecords]="total()" styleClass="p-datatable-sm"
          [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.NUMBER }}</th><th>{{ ui.DATE }}</th><th>{{ ui.SETTLEMENTS.ACCOUNT }}</th><th class="num">{{ ui.SETTLEMENTS.GROSS }}</th>
              <th class="num">{{ ui.SETTLEMENTS.FEE }}</th><th class="num">{{ ui.SETTLEMENTS.NET }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ row.numero }}<span class="muted">{{ row.errorTesoreria }}</span></td>
              <td>{{ row.fecha | isoDate }}</td>
              <td>{{ accountName(row.cuentaProveedorId) }}</td>
              <td class="num">{{ row.bruto | usd }}</td>
              <td class="num">{{ row.comision | usd }}</td>
              <td class="num">{{ row.neto | usd }}</td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="6" class="empty">{{ ui.SETTLEMENTS.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </div>
    <app-data-dialog [(visible)]="visible" [heading]="ui.SETTLEMENTS.NEW" [confirmLabel]="ui.CREATE" [fields]="fields()"
      [busy]="command.busy()" [failure]="command.failure()" (confirmed)="create($event)" />
  `,
})
export class LiquidacionesPageComponent {
  private readonly api = inject(RecaudacionService);
  private readonly submission = new IdempotentSubmission();

  readonly ui = RECAUDACION_UI;
  readonly command = injectCommand();
  readonly visible = signal(false);
  readonly size = 20;
  readonly first = signal(0);
  readonly resource = rxResource({
    params: () => this.first() / this.size,
    stream: ({ params }) => this.api.liquidaciones(params, this.size),
  });
  private readonly accounts = rxResource({ stream: () => this.api.cuentas() });
  readonly rows = computed(() => this.resource.hasValue() ? this.resource.value().contenido : []);
  readonly total = computed(() => this.resource.hasValue() ? this.resource.value().total : 0);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));
  readonly fields = computed<DataField[]>(() => [{
    key: 'cuentaProveedorId', label: this.ui.SETTLEMENTS.ACCOUNT, type: 'select', required: true,
    options: (this.accounts.hasValue() ? this.accounts.value() : []).map(a => ({ value: a.id, label: `${a.codigo} · ${a.nombre}` })),
  }]);

  accountName(id: number): string {
    const account = this.accounts.hasValue() ? this.accounts.value().find(a => a.id === id) : undefined;
    return account ? `${account.codigo} · ${account.nombre}` : '—';
  }

  page(event: TableLazyLoadEvent): void { this.first.set(event.first ?? 0); }

  open(): void {
    this.command.clear();
    this.visible.set(true);
  }

  create(values: DataValues): void {
    const id = values['cuentaProveedorId'] as number;
    this.command.run(this.api.liquidar(id, this.submission.keyFor(values)), this.ui.DONE, () => {
      this.submission.reset();
      this.visible.set(false);
      this.resource.reload();
    });
  }
}
