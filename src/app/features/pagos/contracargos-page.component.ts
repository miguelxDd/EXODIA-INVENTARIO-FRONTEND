import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { RECAUDACION_UI } from '@core/constants';
import { Contracargo } from '@core/models';
import { RecaudacionService } from '@core/services';
import { injectCommand } from '@core/utils/command';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { UsdPipe } from '@shared/pipes/usd.pipe';

@Component({
  selector: 'app-contracargos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [RouterLink, ButtonModule, TableModule, TagModule, ToastModule, DataDialogComponent, LoadErrorComponent,
    RequiereDeshabilitarDirective, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header"><div><h1>{{ ui.DISPUTES.TITLE }}</h1><p>{{ ui.DISPUTES.SUBTITLE }}</p></div></div>
    <section class="surface-panel" aria-labelledby="disputas">
      <h2 id="disputas">{{ ui.DISPUTES.DISPUTES }}</h2>
      @if (error()) {
        <app-load-error [message]="error()" (retry)="resource.reload()" />
      } @else {
        <p-table [value]="rows()" [loading]="resource.isLoading()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.REASON }}</th><th class="num">{{ ui.AMOUNT }}</th><th>{{ ui.DISPUTES.EVIDENCE }}</th><th>{{ ui.STATE }}</th>
              <th><span class="sr-only">{{ ui.ACTIONS }}</span></th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td class="wrap"><a [routerLink]="['/pagos/cobros', row.intencionId]">{{ row.motivo }}</a><span class="muted">{{ row.externaId }}</span></td>
              <td class="num">{{ row.importe | usd }}</td>
              <td class="wrap">{{ row.evidencia ?? '—' }}</td>
              <td><p-tag [value]="stateName(row.estado)" [severity]="row.estado === 'GANADA' ? 'success' : row.estado === 'PERDIDA' ? 'danger' : 'warn'" /></td>
              <td><div class="cell-actions">
                @if (row.estado === 'ABIERTA') {
                  <p-button appRequiereDeshabilitar="pagos.disputa.gestionar" [label]="ui.DISPUTES.ADD_EVIDENCE" size="small" (onClick)="open(row)" />
                }
              </div></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="5" class="empty">{{ ui.DISPUTES.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </section>
    <section class="surface-panel" aria-labelledby="avisos">
      <h2 id="avisos">{{ ui.DISPUTES.NOTICES }}</h2>
      @if (noticesError()) {
        <app-load-error [message]="noticesError()" (retry)="notices.reload()" />
      } @else {
        <p-table [value]="noticeRows()" [loading]="notices.isLoading()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header><tr><th>{{ ui.DISPUTES.EVENT }}</th><th>{{ ui.TYPE }}</th><th>{{ ui.DISPUTES.NOTE }}</th></tr></ng-template>
          <ng-template #body let-row><tr><td>{{ row.eventoExterno }}</td><td>{{ row.tipo }}</td><td class="wrap">{{ row.nota }}</td></tr></ng-template>
          <ng-template #emptymessage><tr><td colspan="3" class="empty">{{ ui.DISPUTES.NO_NOTICES }}</td></tr></ng-template>
        </p-table>
      }
    </section>
    <app-data-dialog [(visible)]="visible" [heading]="ui.DISPUTES.ADD_EVIDENCE" [confirmLabel]="ui.DISPUTES.ADD_EVIDENCE" [fields]="fields"
      [busy]="command.busy()" [failure]="command.failure()" (confirmed)="send($event)" />
  `,
})
export class ContracargosPageComponent {
  private readonly api = inject(RecaudacionService);

  readonly ui = RECAUDACION_UI;
  readonly command = injectCommand();
  readonly visible = signal(false);
  readonly fields: DataField[] = [{ key: 'evidencia', label: RECAUDACION_UI.DISPUTES.EVIDENCE, type: 'textarea', required: true }];
  private target = 0;
  readonly resource = rxResource({ stream: () => this.api.contracargos() });
  readonly notices = rxResource({ stream: () => this.api.avisos() });
  readonly rows = computed(() => this.resource.hasValue() ? this.resource.value() : []);
  readonly noticeRows = computed(() => this.notices.hasValue() ? this.notices.value() : []);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));
  readonly noticesError = computed(() => resourceError(this.notices, this.ui.LOAD_ERROR));

  stateName(value: unknown): string { return this.ui.DISPUTES.STATES[value as 'ABIERTA']; }

  open(item: Contracargo): void {
    this.target = item.id;
    this.command.clear();
    this.visible.set(true);
  }

  send(values: DataValues): void {
    this.command.run(this.api.evidencia(this.target, values['evidencia'] as string), this.ui.DONE, () => {
      this.visible.set(false);
      this.resource.reload();
    });
  }
}
