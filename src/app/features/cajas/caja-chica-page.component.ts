import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { CAJAS_UI } from '@core/constants';
import { FondoCajaChica } from '@core/models';
import { CajaService } from '@core/services';
import { FundsLookup } from '@core/services/funds-lookup.service';
import { injectCommand } from '@core/utils/command';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { UsdPipe } from '@shared/pipes/usd.pipe';

@Component({
  selector: 'app-caja-chica-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, FundsLookup],
  imports: [RouterLink, ButtonModule, TableModule, TagModule, ToastModule, DataDialogComponent, LoadErrorComponent,
    RequiereDeshabilitarDirective, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ ui.PETTY.TITLE }}</h1><p>{{ ui.PETTY.SUBTITLE }}</p></div>
      <p-button appRequiereDeshabilitar="tesoreria.cajachica.gestionar" [label]="ui.PETTY.NEW" icon="pi pi-plus" (onClick)="open(null)" />
    </div>
    <div class="surface-panel">
      @if (error()) {
        <app-load-error [message]="error()" (retry)="resource.reload()" />
      } @else {
        <p-table [value]="rows()" [loading]="resource.isLoading()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.NAME }}</th><th class="num">{{ ui.PETTY.FIXED }}</th><th class="num">{{ ui.PETTY.BALANCE }}</th>
              <th>{{ ui.STATE }}</th><th><span class="sr-only">{{ ui.ACTIONS }}</span></th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/cajas/chica', row.id]">{{ row.codigo }} · {{ row.nombre }}</a></td>
              <td class="num">{{ row.montoFijo | usd }}</td>
              <td class="num">{{ row.saldo | usd }}</td>
              <td><p-tag [value]="row.activo ? ui.PETTY.ACTIVE : ui.PETTY.INACTIVE" [severity]="row.activo ? 'success' : 'secondary'" /></td>
              <td><div class="cell-actions">
                <p-button appRequiereDeshabilitar="tesoreria.cajachica.gestionar" icon="pi pi-pencil" severity="secondary" [text]="true"
                  [ariaLabel]="ui.PETTY.EDIT + ' ' + row.codigo" (onClick)="open(row)" />
              </div></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="5" class="empty">{{ ui.PETTY.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </div>
    <app-data-dialog [(visible)]="visible" [heading]="editing() ? ui.PETTY.EDIT : ui.PETTY.NEW" [confirmLabel]="editing() ? ui.PETTY.SAVE : ui.PETTY.CREATE"
      [fields]="fields()" [busy]="command.busy()" [failure]="command.failure()" (confirmed)="save($event)" />
  `,
})
export class CajaChicaPageComponent {
  private readonly api = inject(CajaService);
  private readonly funds = inject(FundsLookup);
  private readonly submission = new IdempotentSubmission();

  readonly ui = CAJAS_UI;
  readonly command = injectCommand();
  readonly visible = signal(false);
  readonly editing = signal<FondoCajaChica | null>(null);
  readonly resource = rxResource({ stream: () => this.api.fondos() });
  readonly rows = computed(() => this.resource.hasValue() ? this.resource.value() : []);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));
  readonly fields = computed<DataField[]>(() => {
    const f = this.editing();
    return [
      ...(f ? [] : [
        { key: 'codigo', label: this.ui.CODE, type: 'text' as const, required: true, maxLength: 20 },
        { key: 'sucursalId', label: this.ui.BRANCH, type: 'select' as const, options: this.funds.branches() },
      ]),
      { key: 'nombre', label: this.ui.NAME, type: 'text', required: true, maxLength: 120, value: f?.nombre },
      { key: 'montoFijo', label: this.ui.PETTY.FIXED, type: 'money', required: true, min: 0.01, value: f?.montoFijo },
      { key: 'limiteVale', label: this.ui.PETTY.LIMIT, type: 'money', required: true, min: 0.01, value: f?.limiteVale },
      ...(f ? [{ key: 'activo', label: this.ui.PETTY.ACTIVE, type: 'checkbox' as const, value: f.activo }] : []),
    ];
  });

  open(fund: FondoCajaChica | null): void {
    this.editing.set(fund);
    this.command.clear();
    this.funds.loadRegisters();
    this.visible.set(true);
  }

  save(values: DataValues): void {
    const done = () => {
      this.visible.set(false);
      this.submission.reset();
      this.resource.reload();
    };
    const fund = this.editing();
    if (fund) this.command.run(this.api.actualizarFondo(fund.id, { ...values, version: fund.version }), this.ui.DONE, done);
    else this.command.run(this.api.crearFondo(values, this.submission.keyFor(values)), this.ui.DONE, done);
  }
}
