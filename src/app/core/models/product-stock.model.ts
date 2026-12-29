import { Observable } from 'rxjs';

export interface ProductStock {
  /** Null when Inventory did not say: the product can still be chosen and the server decides. */
  readonly available: boolean | null;
  readonly text: string;
}

export interface ProductStockSource {
  /** Null until a warehouse is chosen: no product can be picked yet. */
  readonly warehouseId: number | null;
  readonly warehouseName: string;
  /** Goods of Inventory: a kit has none of its own, so it cannot be moved. */
  readonly kitsAreNotStock?: boolean;
  /** Never errors; a product that is missing is unknown. */
  load(productIds: readonly number[]): Observable<ReadonlyMap<number, ProductStock>>;
}
