import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { PaginaResponse, ReservaFiltros, ReservaResponse } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class ReservaService extends BaseApiService {

  buscar(filtros: ReservaFiltros = {}): Observable<PaginaResponse<ReservaResponse>> {
    return this.getPaginated<ReservaResponse>(API.RESERVAS,
      { ...filtros, pagina: filtros.pagina ?? 0, tamanio: filtros.tamanio ?? 20 });
  }

  porContenedor(contenedorId: number): Observable<ReservaResponse[]> {
    return this.get<ReservaResponse[]>(`${API.RESERVAS}/contenedor/${contenedorId}`);
  }

  /** Releases what is still held; the stock is available again. */
  liberar(id: number): Observable<ReservaResponse> {
    return this.patch<ReservaResponse>(`${API.RESERVAS}/${id}/cancelar`);
  }
}
