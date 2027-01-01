import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { ANTICIPO_ORDEN_UI } from '@core/constants';
import { AnticipoOrden } from '@core/models';
import { OrdenCompraService } from '@core/services';
import { IsoDatePipe } from './iso-date.pipe';
import { UiError, serverDetail } from './orden-utils';

/** Advances Finance holds against the order. */
@Component({
  selector: 'app-orden-anticipos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, IsoDatePipe, MessageModule, TableModule],
  template: `
    <section aria-labelledby="oc-det-adv">
      <h2 id="oc-det-adv">{{ ui.TITLE }}</h2>
      @if (error()) {
        <p-message severity="warn" [text]="error()!" role="alert" />
      } @else if (advances(); as list) {
        @if (list.length) {
          <p-table [value]="list" styleClass="p-datatable-sm" [scrollable]="true">
            <ng-template #header>
              <tr>
                <th>{{ ui.NUMBER }}</th><th>{{ ui.DATE }}</th><th class="num">{{ ui.AMOUNT }}</th>
                <th class="num">{{ ui.APPLIED }}</th><th class="num">{{ ui.AVAILABLE }}</th><th>{{ ui.STATE }}</th>
              </tr>
            </ng-template>
            <ng-template #body let-a>
              <tr>
                <td>{{ a.numero }}</td><td>{{ a.fecha | isoDate }}</td>
                <td class="num">{{ a.importe | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                <td class="num">{{ a.aplicado | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                <td class="num">{{ a.disponible | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
                <td>{{ a.estado }}</td>
              </tr>
            </ng-template>
          </p-table>
        } @else {
          <p class="muted">{{ ui.EMPTY }}</p>
        }
      }
    </section>
  `,
  styles: `
    h2 { margin: 0 0 0.75rem; font-size: 1.15rem; }
    .num { text-align: right; white-space: nowrap; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class OrdenAnticiposComponent {
  private readonly api = inject(OrdenCompraService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = ANTICIPO_ORDEN_UI;
  readonly orderId = input.required<number>();
  readonly advances = signal<AnticipoOrden[] | null>(null);
  readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      const id = this.orderId();
      untracked(() => this.api.anticipos(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: advances => this.advances.set(advances),
        error: (err: UiError) => this.error.set(err.status === 503 ? this.ui.UNAVAILABLE : serverDetail(err) || this.ui.LOAD_ERROR),
      }));
    });
  }
}
