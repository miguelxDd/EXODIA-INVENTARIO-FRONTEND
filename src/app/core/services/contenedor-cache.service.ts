import { Injectable, inject } from '@angular/core';
import { Observable, map, tap } from 'rxjs';
import { ContenedorStockResponse } from '@core/models';
import { ExistenciasService } from './existencias.service';
import { RefCache } from './ref-cache';
import { StockService } from './stock.service';

export const CONTENEDOR_PAGE_SIZE = 100;

export interface ContenedorRef {
  codigoBarras: string;
  sscc?: string;
  productoId: number | null;
  ubicacionId: number | null;
  bodegaId: number | null;
}

const toRef = (c: ContenedorStockResponse): ContenedorRef => ({
  codigoBarras: c.codigoBarras,
  ...(c.sscc && { sscc: c.sscc }),
  productoId: c.productoId,
  ubicacionId: c.ubicacionId ?? null,
  bodegaId: c.bodegaId,
});

const SINGLE = { page: 0, size: 1, productPage: 0, productSize: 1 };

@Injectable({ providedIn: 'root' })
export class ContenedorCacheService extends RefCache<number, ContenedorRef> {
  private readonly stock = inject(StockService);
  private readonly existencias = inject(ExistenciasService);

  load(bodegaId: number, productoId?: number | null): Observable<ContenedorStockResponse[]> {
    return this.stock.stockConsolidado({ bodegaId, productoId: productoId ?? undefined, tamanio: CONTENEDOR_PAGE_SIZE }).pipe(
      tap(page => this.remember(page.contenido)),
      map(page => page.contenido.filter(c => c.stockCantidad > 0)),
    );
  }

  // Only ids that no bodega listing has covered go one by one.
  protected fetch(id: number): Observable<ContenedorRef> {
    return this.existencias.scope({ tipo: 'CONTENEDOR', id }, SINGLE).pipe(map(sheet => {
      const container = sheet.contenedores.contenido[0];
      return {
        codigoBarras: sheet.alcance.codigoBarras ?? sheet.alcance.codigo,
        ...(container?.sscc && { sscc: container.sscc }),
        productoId: container?.productoId ?? sheet.alcance.productoId ?? null,
        ubicacionId: container?.ubicacionId ?? null,
        bodegaId: sheet.alcance.bodegaId ?? null,
      };
    }));
  }

  private remember(list: readonly ContenedorStockResponse[]): void {
    this.entries.update(current => {
      const next = new Map(current);
      list.forEach(c => next.set(c.contenedorId, toRef(c)));
      return next;
    });
  }
}
