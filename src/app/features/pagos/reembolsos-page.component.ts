import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { RECAUDACION_UI } from '@core/constants';
import { EstadoReembolso, Reembolso } from '@core/models';
import { RecaudacionService, SessionService } from '@core/services';
import { injectCommand } from '@core/utils/command';
import { resourceError } from '@core/utils/money-error';
import { DataDialogComponent, DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';

@Component({
  selector: 'app-reembolsos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [ApprovalNoteComponent, RouterLink, ButtonModule, MessageModule, TableModule, TagModule, ToastModule, DataDialogComponent, LoadErrorComponent,
    UsuarioNombreComponent, RequiereDeshabilitarDirective, UsdPipe],
  styleUrl: '../../shared/styles/money.scss',
  template: `
    <p-toast />
    <div class="page-header"><div><h1>{{ ui.REFUNDS.TITLE }}</h1><p>{{ ui.REFUNDS.SUBTITLE }}</p></div></div>
    @if (command.error() && !visible()) { <p-message severity="error" role="alert" [text]="command.error()" /> }
    <div class="surface-panel">
      @if (error()) {
        <app-load-error [message]="error()" (retry)="resource.reload()" />
      } @else {
        <p-table [value]="rows()" [loading]="resource.isLoading()" [lazy]="true" (onLazyLoad)="page($event)" [paginator]="total() > size"
          [rows]="size" [first]="first()" [totalRecords]="total()" styleClass="p-datatable-sm"
          [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.NUMBER }}</th><th>{{ ui.REASON }}</th><th class="num">{{ ui.AMOUNT }}</th><th>{{ ui.STATE }}</th>
              <th><span class="sr-only">{{ ui.ACTIONS }}</span></th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td><a [routerLink]="['/pagos/cobros', row.intencionId]">{{ row.numero }}</a></td>
              <td class="wrap">{{ row.motivo }} <span class="muted"><app-usuario-nombre [id]="row.solicitadoPor" /></span>
                @if (row.motivoRechazo) { <span class="muted">{{ row.motivoRechazo }}</span> }</td>
              <td class="num">{{ row.importe | usd }}</td>
              <td><p-tag [value]="stateName(row.estado)" [severity]="row.estado === 'CONFIRMADO' ? 'success' : row.estado === 'RECHAZADO' ? 'danger' : 'warn'" /><app-approval-note [note]="row.notaAprobacion" /></td>
              <td><div class="cell-actions">
                @if (row.estado === 'PENDIENTE_APROBACION') {
                  @if (row.solicitadoPor === blockedAuthor()) {
                    <span class="muted">{{ ui.OWN }}</span>
                  } @else {
                    <p-button appRequiereDeshabilitar="pagos.reembolso.aprobar" [label]="ui.APPROVE" size="small" (onClick)="approve(row)" />
                    <p-button appRequiereDeshabilitar="pagos.reembolso.aprobar" [label]="ui.REJECT" size="small" severity="danger"
                      [outlined]="true" (onClick)="askReason(row)" />
                  }
                } @else if (row.estado === 'PROCESANDO' || row.estado === 'DESCONOCIDO') {
                  <p-button appRequiereDeshabilitar="pagos.reembolso.registrar" [label]="ui.CHECK" size="small" (onClick)="check(row)" />
                }
              </div></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="5" class="empty">{{ ui.REFUNDS.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </div>
    <app-data-dialog [(visible)]="visible" [heading]="ui.REJECT" [confirmLabel]="ui.REJECT" [fields]="fields" [danger]="true"
      [busy]="command.busy()" [failure]="command.failure()" (confirmed)="reject($event)" />
  `,
})
export class ReembolsosPageComponent {
  private readonly api = inject(RecaudacionService);
  private readonly session = inject(SessionService);

  readonly ui = RECAUDACION_UI;
  readonly command = injectCommand();
  readonly visible = signal(false);
  /** Whose records this person cannot decide on; nobody's for an exempt administrator. */
  readonly blockedAuthor = computed(() => this.session.sinSegundaFirma() ? -1 : this.session.userId());
  readonly fields: DataField[] = [{ key: 'motivo', label: RECAUDACION_UI.REASON, type: 'textarea', required: true }];
  private target = 0;
  readonly size = 20;
  readonly first = signal(0);
  readonly resource = rxResource({
    params: () => this.first() / this.size,
    stream: ({ params }) => this.api.reembolsos(params, this.size),
  });
  readonly rows = computed(() => this.resource.hasValue() ? this.resource.value().contenido : []);
  readonly total = computed(() => this.resource.hasValue() ? this.resource.value().total : 0);
  readonly error = computed(() => resourceError(this.resource, this.ui.LOAD_ERROR));

  stateName(value: unknown): string { return this.ui.REFUNDS.STATES[value as EstadoReembolso]; }

  page(event: TableLazyLoadEvent): void { this.first.set(event.first ?? 0); }

  approve(item: Reembolso): void {
    this.command.run(this.api.aprobarReembolso(item.id), this.ui.DONE, () => this.resource.reload());
  }

  check(item: Reembolso): void {
    this.command.run(this.api.consultarReembolso(item.id), this.ui.DONE, () => this.resource.reload());
  }

  askReason(item: Reembolso): void {
    this.target = item.id;
    this.command.clear();
    this.visible.set(true);
  }

  reject(values: DataValues): void {
    this.command.run(this.api.rechazarReembolso(this.target, values['motivo'] as string), this.ui.DONE, () => {
      this.visible.set(false);
      this.resource.reload();
    });
  }
}
