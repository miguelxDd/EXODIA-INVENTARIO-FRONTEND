import { Injectable } from '@angular/core';
import { EMPTY, Observable, expand, reduce } from 'rxjs';
import { API } from '@core/constants';
import { LotContainer, LotStockFilters, LotStockPage, LotStockRow, LotTrace, PaginaResponse } from '@core/models';
import { BaseApiService } from './base-api.service';

const MAX_PAGE = 100;

@Injectable({ providedIn: 'root' })
export class ExistenciasLoteService extends BaseApiService {
  byLot(filters: LotStockFilters): Observable<LotStockPage> {
    return this.get<LotStockPage>(`${API.STOCK}/por-lote`, { ...filters });
  }

  /** Every lot with stock, page after page. */
  allWithStock(): Observable<LotStockRow[]> {
    const page = (pagina: number) => this.byLot({ pagina, tamanio: MAX_PAGE });
    return page(0).pipe(
      expand(result => result.lotes.ultima ? EMPTY : page(result.lotes.pagina + 1)),
      reduce((rows: LotStockRow[], result) => rows.concat(result.lotes.contenido), []),
    );
  }

  containers(
    loteId: number, pagina: number, tamanio: number, filters: { bodegaId?: number; incluirAgotados?: boolean } = {},
  ): Observable<PaginaResponse<LotContainer>> {
    return this.getPaginated<LotContainer>(`${API.LOTES}/${loteId}/contenedores`, { ...filters, pagina, tamanio });
  }

  trace(loteId: number, pagina: number, tamano: number): Observable<LotTrace> {
    return this.get<LotTrace>(`${API.LOTES}/${loteId}/trazabilidad`, { pagina, tamano });
  }
}
