import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { OrdenPickingResponse, CrearOrdenPickingRequest, PaginaResponse, SurtirPickingRequest, RespaldoRequest, DocumentFilters, PickingReservaResponse } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class PickingService extends BaseApiService {

  listar(pagina = 0, tamanio = 20, filtros: DocumentFilters = {}): Observable<PaginaResponse<OrdenPickingResponse>> {
    return this.getPaginated<OrdenPickingResponse>(API.PICKING, { ...filtros, pagina, tamanio });
  }

  obtenerPorId(id: number): Observable<OrdenPickingResponse> {
    return this.get<OrdenPickingResponse>(`${API.PICKING}/${id}`);
  }

  crear(request: CrearOrdenPickingRequest, idempotencyKey: string = crypto.randomUUID()): Observable<OrdenPickingResponse> {
    return this.postCommand<OrdenPickingResponse>(API.PICKING, request, idempotencyKey);
  }

  ejecutar(id: number, respaldo: RespaldoRequest = {}): Observable<OrdenPickingResponse> {
    const body = Object.keys(respaldo).length ? respaldo : undefined;
    return this.patch<OrdenPickingResponse>(`${API.PICKING}/${id}/ejecutar`, body);
  }

  cancelar(id: number): Observable<OrdenPickingResponse> {
    return this.patch<OrdenPickingResponse>(`${API.PICKING}/${id}/cancelar`);
  }

  surtir(id: number, lineaId: number, request: SurtirPickingRequest, idempotencyKey: string): Observable<OrdenPickingResponse> {
    return this.postCommand<OrdenPickingResponse>(`${API.PICKING}/${id}/lineas/${lineaId}/surtidos`, request, idempotencyKey);
  }

  cerrar(id: number, motivo: string): Observable<OrdenPickingResponse> {
    return this.patch<OrdenPickingResponse>(`${API.PICKING}/${id}/cerrar`, { motivo });
  }

  /** Pending holds of the order, with where each container is. */
  reservas(id: number): Observable<PickingReservaResponse[]> {
    return this.get<PickingReservaResponse[]>(`${API.PICKING}/${id}/reservas`);
  }
}
