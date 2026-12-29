import { Injectable, inject } from '@angular/core';
import { catchError, forkJoin, map, of, shareReplay } from 'rxjs';
import { CATALOGO_UI } from '@core/constants';
import { DisponibleProducto, ProductStock, ProductStockSource } from '@core/models';
import { formatQuantity } from '@core/utils/format-quantity';
import { roundQuantity } from '@core/utils/unidad-opcion';
import { StockService } from './stock.service';
import { UnidadService } from './unidad.service';
import { VentaService } from './venta.service';

const UI = CATALOGO_UI.PICKER.STOCK;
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
        this.stock.disponiblePorProducto(warehouseId, ids).pipe(catchError(() => of(null))),
      ]).pipe(map(([names, rows]) => new Map(ids.map(id => [id, rows === null
        ? unknown
        : this.sumByUnit(rows.filter(row => row.productoId === id), names, warehouseName)])))),
    };
  }

  private sumByUnit(rows: DisponibleProducto[], names: ReadonlyMap<number, string>, warehouseName: string): ProductStock {
    const amounts = rows.filter(row => row.disponible > 0)
      .map(row => this.amount(roundQuantity(row.disponible), names.get(row.unidadId) ?? null));
    return this.describe(amounts.length, warehouseName, UI.AVAILABLE(amounts.join(' · ')));
  }

  private amount(quantity: number, unit: string | null): string {
    return unit ? `${formatQuantity(quantity)} ${unit}` : formatQuantity(quantity);
  }

  private describe(quantity: number, warehouseName: string, text: string): ProductStock {
    return quantity > 0 ? { available: true, text } : { available: false, text: UI.NONE(warehouseName) };
  }
}
