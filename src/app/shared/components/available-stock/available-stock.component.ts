import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, map, of, switchMap } from 'rxjs';
import { INVENTARIO_UI } from '@core/constants';
import { StockService } from '@core/services';
import { roundQuantity } from '@core/utils/unidad-opcion';

interface Query {
  productId: number;
  warehouseId: number;
  unitId: number | null;
}

/** «Disponible: X» of a product in a warehouse: what exits could take today, reservations discounted. */
@Component({
  selector: 'app-available-stock',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <small class="field-hint" role="status">
      @if (available() !== null) { {{ ui.AVAILABLE(available()!, unitLabel()) }} }
    </small>
  `,
})
export class AvailableStockComponent {
  private readonly stock = inject(StockService);

  readonly productId = input<number | null>(null);
  readonly warehouseId = input<number | null>(null);
  readonly unitId = input<number | null>(null);
  readonly unitLabel = input('');

  readonly ui = INVENTARIO_UI.FORM;
  readonly available = signal<number | null>(null);
  private readonly queries = new Subject<Query | null>();

  constructor() {
    this.queries.pipe(
      switchMap(query => query === null ? of(null) : this.stock
        .disponiblesFEFO(query.productId, query.warehouseId, query.unitId ?? undefined)
        .pipe(
          map(containers => roundQuantity(containers
            .reduce((sum, c) => sum + (c.stockCantidad ?? 0) - (c.cantidadReservada ?? 0), 0))),
          // It is only a hint: the server validates the quantity anyway.
          catchError(() => of(null)),
        )),
      takeUntilDestroyed(inject(DestroyRef)),
    ).subscribe(value => this.available.set(value));
    effect(() => {
      const productId = this.productId();
      const warehouseId = this.warehouseId();
      const unitId = this.unitId();
      untracked(() => {
        this.available.set(null);
        this.queries.next(productId === null || warehouseId === null ? null : { productId, warehouseId, unitId });
      });
    });
  }
}
