import { Injectable } from '@angular/core';
import { Observable, forkJoin, map } from 'rxjs';
import { API } from '@core/constants';
import { ContenedorStockResponse, DisponibleProducto, ProductoBodegaStockResponse, PaginaResponse, TotalStockResponse } from '@core/models';
import { BaseApiService } from './base-api.service';

export interface StockConsolidadoFiltros {
  bodegaId?: number;
  productoId?: number;
  bodegaIds?: readonly number[];
  productoIds?: readonly number[];
  proveedorId?: number;
  codigoBarras?: string;
  numeroLote?: string;
  ubicacionId?: number;
  pagina?: number;
  tamanio?: number;
}

@Injectable({ providedIn: 'root' })
export class StockService extends BaseApiService {

  stockConsolidado(filtros: StockConsolidadoFiltros = {}): Observable<PaginaResponse<ContenedorStockResponse>> {
    return this.getPaginated<ContenedorStockResponse>(`${API.STOCK}/consolidado`, {
      ...filtros,
      pagina: filtros.pagina ?? 0,
      tamanio: filtros.tamanio ?? 20,
    });
  }

  totalConsolidado(filtros: StockConsolidadoFiltros = {}): Observable<TotalStockResponse> {
    return this.get<TotalStockResponse>(`${API.STOCK}/consolidado/total`, { ...filtros });
  }

  stockAgrupado(bodegaIds?: readonly number[], productoIds?: readonly number[]): Observable<ProductoBodegaStockResponse[]> {
    return this.get<ProductoBodegaStockResponse[]>(`${API.STOCK}/agrupado`, { bodegaIds, productoIds });
  }

  // Expired containers come too; the window is the company's expiry alert.
  proximosAVencer(bodegaId?: number): Observable<ContenedorStockResponse[]> {
    return this.get<ContenedorStockResponse[]>(`${API.STOCK}/proximos-a-vencer`, { bodegaId });
  }

  /** Hasta 100 productos por llamada; los que no tienen existencias no aparecen. */
  disponiblePorProducto(bodegaId: number, productoIds: readonly number[]): Observable<DisponibleProducto[]> {
    const tramos = Array.from({ length: Math.ceil(productoIds.length / 100) }, (_, i) => productoIds.slice(i * 100, (i + 1) * 100));
    return forkJoin(tramos.map(productoId => this.get<DisponibleProducto[]>(`${API.STOCK}/disponible-por-producto`, { bodegaId, productoId })))
      .pipe(map(filas => filas.flat()));
  }

  disponiblesFEFO(productoId: number, bodegaId: number, unidadId?: number): Observable<ContenedorStockResponse[]> {
    return this.get<ContenedorStockResponse[]>(`${API.STOCK}/disponible-fefo`, { productoId, bodegaId, unidadId });
  }
}
