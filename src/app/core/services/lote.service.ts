import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { LoteResponse, ActualizarLoteRequest, LoteFiltros, PaginaResponse } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class LoteService extends BaseApiService {

  buscar(filtros: LoteFiltros = {}): Observable<PaginaResponse<LoteResponse>> {
    return this.getPaginated<LoteResponse>(`${API.LOTES}/buscar`,
      { ...filtros, pagina: filtros.pagina ?? 0, tamanio: filtros.tamanio ?? 20 });
  }

  obtenerPorId(id: number): Observable<LoteResponse> {
    return this.get<LoteResponse>(`${API.LOTES}/${id}`);
  }

  listarPorVencer(dias: number = 30): Observable<LoteResponse[]> {
    return this.get<LoteResponse[]>(`${API.LOTES}/por-vencer`, { dias });
  }

  actualizarEstado(id: number, request: ActualizarLoteRequest): Observable<LoteResponse> {
    return this.patch<LoteResponse>(`${API.LOTES}/${id}`, request);
  }
}
