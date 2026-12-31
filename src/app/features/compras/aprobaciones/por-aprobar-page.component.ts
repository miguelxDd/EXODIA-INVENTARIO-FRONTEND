import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { COMPRAS_UI } from '@core/constants';
import { OrdenPorAprobar } from '@core/models';
import { OrdenCompraService } from '@core/services';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, serverDetail } from '../ordenes/orden-utils';

@Component({
  selector: 'app-por-aprobar-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, IsoDatePipe, RouterLink, ButtonModule, MessageModule, TableModule, TerceroLabelComponent,
    UsuarioNombreComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button [label]="ui.REFRESH" icon="pi pi-refresh" severity="secondary" [text]="true" [loading]="loading()" (onClick)="load()" />
    </div>

    <section class="surface-panel">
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
            </tr>
          </ng-template>
          <ng-template #emptymessage>
            <tr><td colspan="7" class="empty-msg">{{ ui.EMPTY }}</td></tr>
          </ng-template>
        </p-table>
      }
    </section>
  `,
  styles: `
    .num { text-align: right; white-space: nowrap; }
    .empty-msg { text-align: center; padding: 1.5rem; color: var(--p-text-muted-color); }
  `,
})
export class PorAprobarPageComponent {
  private readonly ordenes = inject(OrdenCompraService);
  private readonly destroyRef = inject(DestroyRef);
  readonly ui = COMPRAS_UI.INBOX;
  readonly common = COMPRAS_UI.COMMON;
  readonly orders = signal<OrdenPorAprobar[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() { this.load(); }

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
