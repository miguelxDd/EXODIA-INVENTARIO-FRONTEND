// Uso: <app-stock-by-product [bodegaIds]="bodegas" [productoIds]="productos" [unitNames]="nombres" />
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { TableModule } from 'primeng/table';
import { Subject, catchError, of, switchMap } from 'rxjs';
import { INVENTARIO_UI } from '@core/constants';
import { ProductoBodegaStockResponse } from '@core/models';
import { StockService } from '@core/services';
import { formatQuantity } from '@core/utils/format-quantity';
import { formatUnitCost } from '@core/utils/format-money';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { BodegaLabelComponent } from '@shared/components/bodega-label/bodega-label.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { injectSeesCosts } from '@core/utils/inject-sees-costs';

@Component({
  selector: 'app-stock-by-product',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, MessageModule, TableModule, BodegaLabelComponent, ProductoLabelComponent],
  template: `
    <p class="muted">{{ ui.BY_PRODUCT_HINT }}</p>
    @if (error()) {
      <div role="alert">
        <p-message severity="error" [text]="error()!" />
        <p-button type="button" [label]="retryLabel" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
      </div>
    } @else {
      <p-table [value]="rows()" [loading]="loading()" [paginator]="rows().length > 20" [rows]="20" [rowHover]="true"
        styleClass="p-datatable-sm" [tableStyle]="{ 'min-width': '40rem' }">
        <ng-template #header>
          <tr>
            <th>{{ ui.COLUMNS.PRODUCT }}</th><th>{{ ui.COLUMNS.BODEGA }}</th><th class="num">{{ ui.COLUMNS.STOCK }}</th>
            <th>{{ ui.COLUMNS.UNIT }}</th>@if (seesCosts()) { <th class="num">{{ ui.COLUMNS.AVERAGE_COST }}</th> }
          </tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td><app-producto-label [id]="row.productoId" /></td>
            <td><app-bodega-label [id]="row.bodegaId" /></td>
            <td class="num">{{ row.stock }}</td>
            <td>{{ row.unit }}</td>
            @if (seesCosts()) { <td class="num">{{ row.cost }}</td> }
          </tr>
        </ng-template>
        <ng-template #emptymessage>
          <tr><td colspan="5" class="empty-msg">{{ ui.BY_PRODUCT_EMPTY }}</td></tr>
        </ng-template>
      </p-table>
    }
  `,
  styles: `
    .muted { color: var(--p-text-muted-color); }
    .num { text-align: right; }
  `,
})
export class StockByProductComponent {
  readonly seesCosts = injectSeesCosts();
  private readonly stock = inject(StockService);

  readonly bodegaIds = input<readonly number[]>([]);
  readonly productoIds = input<readonly number[]>([]);
  readonly unitNames = input<ReadonlyMap<number, string>>(new Map());

  protected readonly ui = INVENTARIO_UI.STOCK;
  protected readonly retryLabel = INVENTARIO_UI.COMMON.RETRY;
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  private readonly data = signal<ProductoBodegaStockResponse[]>([]);
  private readonly loads = new Subject<void>();

  readonly rows = computed(() => this.data().map(row => ({
    ...row,
    stock: formatQuantity(row.stockCantidad),
    unit: this.unitNames().get(row.unidadId) ?? INVENTARIO_UI.COMMON.EMPTY_VALUE,
    cost: row.costoPromedio == null ? INVENTARIO_UI.COMMON.EMPTY_VALUE : formatUnitCost(row.costoPromedio),
  })));

  constructor() {
    this.loads.pipe(
      switchMap(() => {
        this.loading.set(true);
        this.error.set(null);
        return this.stock.stockAgrupado(this.bodegaIds(), this.productoIds()).pipe(catchError((err: unknown) => {
          this.error.set(inventarioErrorMessage(err, INVENTARIO_UI.STOCK.BY_PRODUCT_ERROR));
          return of([]);
        }));
      }),
      takeUntilDestroyed(),
    ).subscribe(rows => {
      this.data.set(rows);
      this.loading.set(false);
    });
    effect(() => {
      this.bodegaIds();
      this.productoIds();
      untracked(() => this.load());
    });
  }

  load(): void {
    this.loads.next();
  }
}
