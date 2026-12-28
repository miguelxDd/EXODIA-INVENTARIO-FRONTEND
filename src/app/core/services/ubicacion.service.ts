import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  UbicacionResponse, CrearUbicacionRequest, ActualizarUbicacionRequest, VistaPreviaUbicacion, BuscarUbicacionesFiltros, PaginaResponse,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class UbicacionService extends BaseApiService {

  listarPorBodega(bodegaId: number): Observable<UbicacionResponse[]> {
    return this.get<UbicacionResponse[]>(API.UBICACIONES, { bodegaId });
  }

  obtenerPorId(id: number): Observable<UbicacionResponse> {
    return this.get<UbicacionResponse>(`${API.UBICACIONES}/${id}`);
  }

  buscar(filtros: BuscarUbicacionesFiltros): Observable<PaginaResponse<UbicacionResponse>> {
    return this.getPaginated<UbicacionResponse>(`${API.UBICACIONES}/buscar`, { ...filtros });
  }

  vistaPrevia(request: CrearUbicacionRequest): Observable<VistaPreviaUbicacion> {
    return this.post<VistaPreviaUbicacion>(`${API.UBICACIONES}/vista-previa`, request);
  }

  crear(request: CrearUbicacionRequest): Observable<UbicacionResponse> {
    return this.post<UbicacionResponse>(API.UBICACIONES, request);
  }

  actualizar(id: number, request: ActualizarUbicacionRequest): Observable<UbicacionResponse> {
    return this.patch<UbicacionResponse>(`${API.UBICACIONES}/${id}`, request);
  }

  desactivar(id: number): Observable<void> {
    return this.delete(`${API.UBICACIONES}/${id}/desactivar`);
  }
}
