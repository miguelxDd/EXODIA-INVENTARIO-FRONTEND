import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  ConteoFisicoResponse,
  CrearConteoFisicoRequest,
  RegistrarConteoLineaRequest,
  CrearConteoAlcanceRequest,
  PaginaResponse, DocumentFilters
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class ConteoFisicoService extends BaseApiService {

  listar(pagina = 0, tamanio = 20, filtros: DocumentFilters = {}): Observable<PaginaResponse<ConteoFisicoResponse>> {
    return this.getPaginated<ConteoFisicoResponse>(API.CONTEOS, { ...filtros, pagina, tamanio });
  }

  obtenerPorId(id: number): Observable<ConteoFisicoResponse> {
    return this.get<ConteoFisicoResponse>(`${API.CONTEOS}/${id}`);
  }

  crear(request: CrearConteoFisicoRequest, idempotencyKey: string = crypto.randomUUID()): Observable<ConteoFisicoResponse> {
    return this.postCommand<ConteoFisicoResponse>(API.CONTEOS, request, idempotencyKey);
  }

  crearPorAlcance(request: CrearConteoAlcanceRequest, idempotencyKey: string): Observable<ConteoFisicoResponse> {
    return this.postCommand<ConteoFisicoResponse>(`${API.CONTEOS}/por-alcance`, request, idempotencyKey);
  }

  registrarLinea(conteoId: number, request: RegistrarConteoLineaRequest): Observable<ConteoFisicoResponse> {
    return this.post<ConteoFisicoResponse>(`${API.CONTEOS}/${conteoId}/lineas`, request);
  }

  aplicar(id: number): Observable<ConteoFisicoResponse> {
    return this.patch<ConteoFisicoResponse>(`${API.CONTEOS}/${id}/aplicar`);
  }

  cancelar(id: number): Observable<ConteoFisicoResponse> {
    return this.patch<ConteoFisicoResponse>(`${API.CONTEOS}/${id}/cancelar`);
  }
}
