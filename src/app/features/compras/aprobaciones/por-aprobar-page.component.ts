import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { COMPRAS_UI } from '@core/constants';
import { OrdenPorAprobar } from '@core/models';
import { OrdenCompraService } from '@core/services';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, actionFailure, serverDetail } from '../ordenes/orden-utils';

@Component({
  selector: 'app-por-aprobar-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [CurrencyPipe, IsoDatePipe, RouterLink, ButtonModule, ConfirmDialogModule, MessageModule, TableModule,
    ToastModule, TerceroLabelComponent, UsuarioNombreComponent],
  template: `
    <p-toast />
    <p-confirmDialog />
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button [label]="ui.REFRESH" icon="pi pi-refresh" severity="secondary" [text]="true" [loading]="loading()" (onClick)="refresh()" />
    </div>

    <section class="surface-panel">
      @if (actionError()) {
        <div class="action-error" role="alert"><p-message severity="error" [text]="actionError()!" /></div>
      }
      @if (error()) {
        <div role="alert"><p-message severity="error" [text]="error()!" /></div>
      } @else {
        <p-table [value]="orders()" [loading]="loading()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr>
              <th>{{ ui.COLUMNS.NUMBER }}</th>
              <th>{{ ui.COLUMNS.SUPPLIER }}</th>
              <th>{{ ui.COLUMNS.BRANCH }}</th>
              <th>{{ ui.COLUMNS.ISSUE_DATE }}</th>
              <th class="num">{{ ui.COLUMNS.TOTAL }}</th>
              <th>{{ ui.COLUMNS.LEVEL }}</th>
              <th>{{ ui.COLUMNS.CREATED_BY }}</th>
              <th>{{ ui.COLUMNS.ACTIONS }}</th>
            </tr>
          </ng-template>
          <ng-template #body let-order>
            <tr>
              <td><a [routerLink]="['/compras/ordenes', order.id]">{{ order.numero }}</a></td>
              <td><app-tercero-label [id]="order.proveedorId" /></td>
              <td>{{ order.sucursal?.nombre ?? common.UNKNOWN_BRANCH }}</td>
              <td>{{ order.fechaEmision | isoDate }}</td>
              <td class="num">{{ order.total | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td>{{ ui.LEVEL_OF(order.nivel, order.niveles) }} · {{ order.nivelNombre }}</td>
              <td><app-usuario-nombre [id]="order.creadoPor" /></td>
              <td>
                <p-button [label]="ui.APPROVE" icon="pi pi-check" size="small" [ariaLabel]="ui.APPROVE_ARIA(order.numero)"
                  [loading]="approving() === order.id" [disabled]="approving() !== null" (onClick)="confirmApprove(order)" />
              </td>
            </tr>
          </ng-template>
          <ng-template #emptymessage>
            <tr><td colspan="8" class="empty-msg">{{ ui.EMPTY }}</td></tr>
          </ng-template>
        </p-table>
      }
    </section>
  `,
  styles: `
    .num { text-align: right; white-space: nowrap; }
    .action-error { margin-bottom: 0.75rem; }
    .empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }
  `,
})
export class PorAprobarPageComponent {
  private readonly ordenes = inject(OrdenCompraService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly confirm = inject(ConfirmationService);
  private readonly toast = inject(MessageService);
  readonly ui = COMPRAS_UI.INBOX;
  readonly common = COMPRAS_UI.COMMON;
  readonly orders = signal<OrdenPorAprobar[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly approving = signal<number | null>(null);
  readonly actionError = signal<string | null>(null);

  constructor() { this.load(); }

  refresh(): void {
    this.actionError.set(null);
    this.load();
  }

  confirmApprove(order: OrdenPorAprobar): void {
    this.confirm.confirm({
      header: order.numero,
      message: this.ui.CONFIRM_APPROVE(order.numero),
      icon: 'pi pi-question-circle',
      acceptLabel: this.ui.APPROVE,
      rejectLabel: this.common.CANCEL,
      accept: () => this.approve(order),
    });
  }

  private approve({ id, numero, version }: OrdenPorAprobar): void {
    this.approving.set(id);
    this.actionError.set(null);
    this.ordenes.aprobar(id, version).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: order => {
        this.approving.set(null);
        const partial = order.estado === 'PENDIENTE_APROBACION';
        this.toast.add({ severity: 'success', summary: partial ? this.ui.SIGNED(numero) : this.ui.APPROVED(numero) });
        this.load();
      },
      error: (err: UiError) => {
        this.approving.set(null);
        const { message, reload } = actionFailure(err);
        this.actionError.set(`${numero}: ${message}`);
        if (reload) this.load();
      },
    });
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.ordenes.porAprobar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        this.orders.set(list);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }
}
