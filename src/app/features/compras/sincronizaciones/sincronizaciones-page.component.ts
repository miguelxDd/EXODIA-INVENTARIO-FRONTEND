import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { SINCRONIZACION_UI } from '@core/constants';
import { SincronizacionPendiente } from '@core/models';
import { SincronizacionCompraService } from '@core/services';
import { readApiError } from '@core/utils/api-error';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { command, resource } from '@shared/utils/resource';

@Component({
  selector: 'app-sincronizaciones-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, RouterLink, ButtonModule, MessageModule, TableModule, TagModule, LoadErrorComponent, RequiereDirective],
  template: `
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <p-button [label]="ui.REFRESH" icon="pi pi-refresh" severity="secondary" [outlined]="true" [loading]="list.loading()"
        (onClick)="load()" />
    </div>
    <section class="surface-panel">
      @if (notice(); as n) { <div role="status"><p-message [severity]="n.severity" [text]="n.text" /></div> }
      @if (retrying.error()) { <div role="alert"><p-message severity="error" [text]="retrying.error()!" /></div> }
      @if (list.error()) {
        <app-load-error [message]="list.error()!" (retry)="load()" />
      } @else {
        <p-table [value]="list.data() ?? []" [loading]="list.loading()" styleClass="p-datatable-sm" [scrollable]="true"
          [tableStyle]="{ 'min-width': '62rem' }">
          <ng-template #header>
            <tr>
              <th>{{ ui.DOCUMENT }}</th><th>{{ ui.DESTINATION }}</th><th>{{ ui.STATE }}</th>
              <th class="num">{{ ui.ATTEMPTS }}</th><th>{{ ui.LAST_ERROR }}</th><th>{{ ui.NEXT }}</th><th></th>
            </tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td>
                <strong>{{ type(row) }} · {{ row.documento }}</strong>
                <div class="links">
                  @if (row.ordenId) {
                    <a [routerLink]="['/compras/ordenes', row.ordenId]">{{ ui.ORDER }} {{ row.ordenNumero }}</a>
                  }
                  @if (row.facturaId) { <a [routerLink]="['/compras/facturas', row.facturaId]">{{ ui.INVOICE }}</a> }
                </div>
              </td>
              <td>{{ destination(row) }}</td>
              <td><p-tag [value]="state(row)" [severity]="row.estado === 'FALLIDA' ? 'danger' : 'warn'" /></td>
              <td class="num">{{ row.intentos }}</td>
              <td class="error-text">{{ row.ultimoError || '—' }}</td>
              <td>{{ row.proximoIntento ? (row.proximoIntento | date: 'dd/MM/yyyy HH:mm') : '—' }}</td>
              <td>
                <p-button *appRequiere="'compras.sincronizacion.reintentar'" [label]="ui.RETRY" icon="pi pi-replay"
                  size="small" [outlined]="true" [loading]="retrying.busy() && current() === row" [disabled]="retrying.busy()"
                  [ariaLabel]="ui.RETRY_ARIA(row.documento)" (onClick)="retry(row)" />
              </td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="7" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </section>
  `,
  styles: `
    .num { text-align: right; }
    .links { display: flex; flex-wrap: wrap; gap: var(--space-md); }
    .error-text { max-width: 22rem; overflow-wrap: anywhere; }
    p-message { display: block; margin-bottom: var(--space-md); }
  `,
})
export class SincronizacionesPageComponent {
  private readonly api = inject(SincronizacionCompraService);

  readonly ui = SINCRONIZACION_UI;
  readonly list = resource<SincronizacionPendiente[]>();
  readonly retrying = command();
  readonly current = signal<SincronizacionPendiente | null>(null);
  readonly notice = signal<{ severity: 'success' | 'info' | 'warn'; text: string } | null>(null);

  constructor() {
    this.load();
  }

  type(row: SincronizacionPendiente): string { return this.ui.TYPES[row.tipo]; }

  destination(row: SincronizacionPendiente): string { return this.ui.DESTINATIONS[row.destino]; }

  state(row: SincronizacionPendiente): string { return this.ui.STATES[row.estado]; }

  load(): void {
    this.list.load(this.api.pendientes());
  }

  retry(row: SincronizacionPendiente): void {
    if (this.retrying.busy()) return;
    this.current.set(row);
    this.notice.set(null);
    this.retrying.run(this.api.reintentar(row.tipo, row.id), result => {
      if (result.resuelto || !result.pendiente) {
        this.notice.set({ severity: 'success', text: this.ui.RESOLVED(row.documento) });
      } else {
        this.notice.set({ severity: 'warn', text: this.ui.STILL_PENDING(row.documento) });
      }
      this.load();
    }, failure => {
      const { estado } = readApiError(failure);
      if (estado === 404) {
        this.retrying.reset();
        this.notice.set({ severity: 'info', text: this.ui.ALREADY_RESOLVED });
        this.load();
      } else if (estado === 503) {
        this.retrying.error.set(this.ui.UNAVAILABLE);
      }
    });
  }
}
