import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  CrearMaximoMinimoRequest, MaximoMinimoFiltros, MaximoMinimoResponse, MaximoMinimoValues, ResumenMaximoMinimoResponse,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class MaximoMinimoService extends BaseApiService {

  listar(filtros: MaximoMinimoFiltros = {}): Observable<MaximoMinimoResponse[]> {
    return this.get<MaximoMinimoResponse[]>(API.MAXIMOS_MINIMOS, { ...filtros });
  }

  resumen(bodegaId?: number): Observable<ResumenMaximoMinimoResponse> {
    return this.get<ResumenMaximoMinimoResponse>(`${API.MAXIMOS_MINIMOS}/resumen`, { bodegaId });
  }

  /** Re-reads the stock and warns about the rules that just fell below their minimum. */
  recalcular(bodegaId?: number, productoId?: number): Observable<MaximoMinimoResponse[]> {
    const query = new URLSearchParams();
    if (bodegaId != null) query.set('bodegaId', String(bodegaId));
    if (productoId != null) query.set('productoId', String(productoId));
    const suffix = query.size ? `?${query}` : '';
    return this.post<MaximoMinimoResponse[]>(`${API.MAXIMOS_MINIMOS}/recalculo${suffix}`, {});
  }

  crear(request: CrearMaximoMinimoRequest): Observable<MaximoMinimoResponse> {
    return this.post<MaximoMinimoResponse>(API.MAXIMOS_MINIMOS, request);
  }

  actualizar(id: number, request: MaximoMinimoValues): Observable<MaximoMinimoResponse> {
    return this.patch<MaximoMinimoResponse>(`${API.MAXIMOS_MINIMOS}/${id}`, request);
  }

  desactivar(id: number): Observable<void> {
    return this.delete(`${API.MAXIMOS_MINIMOS}/${id}/desactivar`);
  }
}
