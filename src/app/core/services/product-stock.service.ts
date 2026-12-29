import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, from, map, mergeMap, of, shareReplay, toArray } from 'rxjs';
import { CATALOGO_UI } from '@core/constants';
import { ContenedorStockResponse, ProductStock, ProductStockSource } from '@core/models';
import { formatQuantity } from '@core/utils/format-quantity';
import { roundQuantity } from '@core/utils/unidad-opcion';
import { StockService } from './stock.service';
import { UnidadService } from './unidad.service';
import { VentaService } from './venta.service';

const UI = CATALOGO_UI.PICKER.STOCK;
// Inventory answers one product at a time.
const PARALLEL_QUERIES = 4;
const unknown: ProductStock = { available: null, text: UI.UNKNOWN };

/** What each warehouse can give out of a product, net of reservations, for the screens that take goods out. */
@Injectable({ providedIn: 'root' })
export class ProductStockService {
  private readonly ventas = inject(VentaService);
  private readonly stock = inject(StockService);
  private readonly units = inject(UnidadService);

  /** Through Sales: a seller has no permission on Inventory. */
  forSale(warehouseId: number | null, warehouseName: string): ProductStockSource {
    return {
      warehouseId,
      warehouseName,
      load: ids => warehouseId === null || !ids.length ? of(new Map()) : this.ventas.existencias(warehouseId, ids).pipe(
        map(rows => new Map(rows.map(row => [row.productoId, row.existencias === null ? unknown : this.describe(
          row.existencias,
          warehouseName,
          row.kit ? UI.BUILDABLE(formatQuantity(row.existencias))
            : UI.AVAILABLE(this.amount(row.existencias, row.unidadNombre)),
        )]))),
        catchError(() => of(new Map<number, ProductStock>())),
      ),
    };
  }

  forInventory(warehouseId: number | null, warehouseName: string): ProductStockSource {
    const names$ = this.units.listar().pipe(
      map(units => new Map(units.map(unit => [unit.id, unit.nombre]))),
      catchError(() => of(new Map<number, string>())),
      shareReplay(1),
    );
    return {
      warehouseId,
      warehouseName,
      kitsAreNotStock: true,
      load: ids => warehouseId === null || !ids.length ? of(new Map()) : forkJoin([
        names$,
        from(ids).pipe(
          mergeMap(id => this.containers(id, warehouseId).pipe(map(containers => ({ id, containers }))), PARALLEL_QUERIES),
          toArray(),
        ),
      ]).pipe(map(([names, found]) => new Map(found.map(({ id, containers }) =>
        [id, containers === null ? unknown : this.sumByUnit(containers, names, warehouseName)])))),
    };
  }

  private containers(productId: number, warehouseId: number): Observable<ContenedorStockResponse[] | null> {
    return this.stock.disponiblesFEFO(productId, warehouseId).pipe(catchError(() => of(null)));
  }

  private sumByUnit(containers: ContenedorStockResponse[], names: ReadonlyMap<number, string>, warehouseName: string): ProductStock {
    const totals = new Map<number, number>();
    for (const c of containers) {
      const free = c.cantidadDisponible ?? c.stockCantidad - (c.cantidadReservada ?? 0);
      totals.set(c.unidadId, roundQuantity((totals.get(c.unidadId) ?? 0) + free));
    }
    const amounts = [...totals].filter(([, total]) => total > 0)
      .map(([unitId, total]) => this.amount(total, names.get(unitId) ?? null));
    return this.describe(amounts.length, warehouseName, UI.AVAILABLE(amounts.join(' · ')));
  }

  private amount(quantity: number, unit: string | null): string {
    return unit ? `${formatQuantity(quantity)} ${unit}` : formatQuantity(quantity);
  }

  private describe(quantity: number, warehouseName: string, text: string): ProductStock {
    return quantity > 0 ? { available: true, text } : { available: false, text: UI.NONE(warehouseName) };
  }
}
