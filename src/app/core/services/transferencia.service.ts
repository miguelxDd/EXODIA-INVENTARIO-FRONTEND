import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API } from '@core/constants';
import {
  TransferenciaResponse,
  CrearTransferenciaRequest,
  RecibirTransferenciaRequest,
  PaginaResponse,
  CierreForzadoRequest,
  ApiResponse, DocumentFilters, TransferenciaLineaRequest
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class TransferenciaService extends BaseApiService {

  listar(pagina = 0, tamanio = 20, filtros: DocumentFilters = {}): Observable<PaginaResponse<TransferenciaResponse>> {
    return this.getPaginated<TransferenciaResponse>(API.TRANSFERENCIAS, { ...filtros, pagina, tamanio });
  }

  obtenerPorId(id: number): Observable<TransferenciaResponse> {
    return this.get<TransferenciaResponse>(`${API.TRANSFERENCIAS}/${id}`);
  }

  crear(request: CrearTransferenciaRequest, idempotencyKey: string = crypto.randomUUID()): Observable<TransferenciaResponse> {
    return this.postCommand<TransferenciaResponse>(API.TRANSFERENCIAS, request, idempotencyKey);
  }

  /** Without `reservar` the company setting decides whether the origin stock is held. */
  confirmar(id: number, reservar?: boolean): Observable<TransferenciaResponse> {
    return this.patch<TransferenciaResponse>(`${API.TRANSFERENCIAS}/${id}/confirmar`, undefined,
      reservar === undefined ? undefined : { reservar });
  }

  reemplazarLineas(id: number, lineas: TransferenciaLineaRequest[]): Observable<TransferenciaResponse> {
    return this.put<TransferenciaResponse>(`${API.TRANSFERENCIAS}/${id}/lineas`, { lineas });
  }

  despachar(id: number): Observable<TransferenciaResponse> {
    return this.patch<TransferenciaResponse>(`${API.TRANSFERENCIAS}/${id}/despachar`);
  }

  recibir(id: number, request: RecibirTransferenciaRequest): Observable<TransferenciaResponse> {
    return this.patch<TransferenciaResponse>(`${API.TRANSFERENCIAS}/${id}/recibir`, request);
  }

  cancelar(id: number): Observable<TransferenciaResponse> {
    return this.patch<TransferenciaResponse>(`${API.TRANSFERENCIAS}/${id}/cancelar`);
  }

  cerrarConFaltantes(id: number, request: CierreForzadoRequest, idempotencyKey: string): Observable<TransferenciaResponse> {
    return this.http
      .patch<ApiResponse<TransferenciaResponse>>(this.url(`${API.TRANSFERENCIAS}/${id}/cierre-forzado`), request,
        { headers: { 'Idempotency-Key': idempotencyKey } })
      .pipe(map(r => r.datos));
  }
}
