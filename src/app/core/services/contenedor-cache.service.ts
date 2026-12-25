import { Injectable, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { ContenedorStockResponse } from '@core/models';
import { StockService } from './stock.service';

export const CONTENEDOR_PAGE_SIZE = 100;

@Injectable({ providedIn: 'root' })
export class ContenedorCacheService {
  private readonly stock = inject(StockService);

  readonly entries = signal<ReadonlyMap<number, ContenedorStockResponse>>(new Map());

  load(bodegaId: number, productoId?: number | null): Observable<ContenedorStockResponse[]> {
    return this.stock.stockConsolidado({ bodegaId, productoId: productoId ?? undefined, tamanio: CONTENEDOR_PAGE_SIZE }).pipe(
      map(page => page.contenido.filter(c => c.stockCantidad > 0)),
      tap(list => this.entries.update(current => {
        const next = new Map(current);
        list.forEach(c => next.set(c.contenedorId, c));
        return next;
      })),
    );
  }

  codeOf(id: number): string {
    return this.entries().get(id)?.codigoBarras ?? `#${id}`;
  }
}
