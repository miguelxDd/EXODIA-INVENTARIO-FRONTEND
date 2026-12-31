import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Observable } from 'rxjs';
import { VENTAS_APROBACIONES_UI } from '@core/constants';
import { AprobacionVenta } from '@core/models';
import { VentaGestionService } from '@core/services';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { UiError, errorText, longDateTime } from '../ventas/venta-utils';

@Component({
  selector: 'app-aprobaciones-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, RouterLink, ButtonModule, ConfirmDialogModule, MessageModule, TableModule, TagModule, LoadErrorComponent],
  providers: [ConfirmationService],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button [label]="ui.REFRESH" icon="pi pi-refresh" severity="secondary" [outlined]="true" [loading]="loading()" (onClick)="load()" />
    </div>

    @if (loadError()) { <app-load-error [message]="loadError()!" (retry)="load()" /> }
    @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
    @if (notice()) { <p-message severity="success" [text]="notice()!" role="status" /> }

    @if (!loadError()) {
      <div class="surface-panel">
      <p-table [value]="rows()" [loading]="loading()" [scrollable]="true">
        <ng-template #header>
          <tr>
            <th>{{ ui.COLUMNS.TYPE }}</th><th>{{ ui.COLUMNS.DOCUMENT }}</th><th>{{ ui.COLUMNS.CUSTOMER }}</th><th>{{ ui.COLUMNS.DETAIL }}</th>
            <th class="num">{{ ui.COLUMNS.AMOUNT }}</th><th>{{ ui.COLUMNS.REQUESTED }}</th><th></th>
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td><p-tag [value]="row.typeLabel" severity="secondary" /></td>
            <td><a [routerLink]="row.link" [attr.aria-label]="ui.OPEN(row.numero)">{{ row.numero }}</a></td>
            <td>{{ row.clienteNombre }}</td>
            <td>{{ row.detalle }}</td>
            <td class="num">{{ row.importe | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
            <td>{{ row.solicitadoPorNombre }}@if (row.date) { <small class="block muted">{{ row.date }}</small> }</td>
            <td class="actions">
              <p-button [label]="ui.APPROVE" size="small" [loading]="busy() === row.key" [ariaLabel]="ui.APPROVE_ARIA(row.numero)"
                (onClick)="ask(row, true)" />
              @if (row.tipo === 'DEVOLUCION') {
                <p-button [label]="ui.REJECT" size="small" severity="danger" [outlined]="true" [ariaLabel]="ui.REJECT_ARIA(row.numero)"
                  (onClick)="ask(row, false)" />
              }
            </td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="7">{{ ui.EMPTY }}</td></tr></ng-template>
      </p-table>
      </div>
    }
    <p-confirmDialog />
  `,
  styles: `
    .num { text-align: right; white-space: nowrap; }
    .actions { display: flex; gap: 0.5rem; }
    .block { display: block; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class AprobacionesPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ventas = inject(VentaGestionService);
  private readonly confirm = inject(ConfirmationService);

  readonly ui = VENTAS_APROBACIONES_UI;
  private readonly items = signal<readonly AprobacionVenta[]>([]);
  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly busy = signal<string | null>(null);

  readonly rows = computed(() => this.items().map(item => ({
    ...item,
    key: `${item.tipo}-${item.id}`,
    typeLabel: VENTAS_APROBACIONES_UI.TYPES[item.tipo],
    date: item.solicitadoEn ? longDateTime(item.solicitadoEn) : '',
    link: item.tipo === 'MARGEN_PEDIDO' ? ['/ventas/pedidos', item.id]
      : item.tipo === 'COMISION' ? ['/ventas/comisiones']
        : ['/ventas/ventas', item.ventaId ?? item.id],
  })));

  constructor() { this.load(); }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.ventas.aprobaciones().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: items => {
        this.items.set(items);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.loading.set(false);
        this.loadError.set(errorText(err, this.ui.LOAD_ERROR));
      },
    });
  }

  ask(row: AprobacionVenta, approve: boolean): void {
    const what = `${VENTAS_APROBACIONES_UI.TYPES[row.tipo].toLowerCase()} ${row.numero}`;
    this.confirm.confirm({
      header: this.ui.CONFIRM_TITLE,
      message: approve ? this.ui.CONFIRM_APPROVE(what) : this.ui.CONFIRM_REJECT(what),
      acceptLabel: approve ? this.ui.APPROVE : this.ui.REJECT,
      rejectLabel: 'Cancelar',
      accept: () => this.decide(row, approve),
    });
  }

  decide(row: AprobacionVenta, approve: boolean): void {
    this.busy.set(`${row.tipo}-${row.id}`);
    this.error.set(null);
    this.notice.set(null);
    this.command(row, approve).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(null);
        this.notice.set(approve ? this.ui.APPROVED(row.numero) : this.ui.REJECTED(row.numero));
        this.load();
      },
      error: (err: UiError) => {
        this.busy.set(null);
        this.error.set(errorText(err, this.ui.ERROR));
        this.load();
      },
    });
  }

  private command(row: AprobacionVenta, approve: boolean): Observable<unknown> {
    switch (row.tipo) {
      case 'MARGEN_VENTA': return this.ventas.aprobarMargen(row.id);
      case 'MARGEN_PEDIDO': return this.ventas.aprobarMargenPedido(row.id);
      case 'COMISION': return this.ventas.avanzarLiquidacion(row.id, 'aprobar');
      case 'DEVOLUCION':
        return approve ? this.ventas.aprobarDevolucion(row.ventaId!, row.id) : this.ventas.rechazarDevolucion(row.ventaId!, row.id);
    }
  }
}
