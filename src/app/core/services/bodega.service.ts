import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { BodegaResponse, CrearBodegaRequest, ActualizarBodegaRequest } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class BodegaService extends BaseApiService {

  /**
   * Active warehouses of the company. Filtering by the head office also returns those without a branch.
   * With a filter the server answers 503 INV-SUC-003 if it cannot read the branches.
   */
  listar(sucursalId?: number): Observable<BodegaResponse[]> {
    return this.get<BodegaResponse[]>(API.BODEGAS, { sucursalId });
  }

  obtenerPorId(id: number): Observable<BodegaResponse> {
    return this.get<BodegaResponse>(`${API.BODEGAS}/${id}`);
  }

  crear(request: CrearBodegaRequest): Observable<BodegaResponse> {
    return this.post<BodegaResponse>(API.BODEGAS, request);
  }

  actualizar(id: number, request: ActualizarBodegaRequest): Observable<BodegaResponse> {
    return this.patch<BodegaResponse>(`${API.BODEGAS}/${id}`, request);
  }

  desactivar(id: number): Observable<void> {
    return this.delete(`${API.BODEGAS}/${id}/desactivar`);
  }
}
