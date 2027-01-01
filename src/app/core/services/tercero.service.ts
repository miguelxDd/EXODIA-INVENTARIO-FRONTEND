import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { CatalogoPagina, DatosFiscalesRequest, TerceroRequest, TerceroResponse, TercerosFiltros } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class TerceroService extends BaseApiService {

  listar(filtros: TercerosFiltros = {}): Observable<CatalogoPagina<TerceroResponse>> {
    return this.get<CatalogoPagina<TerceroResponse>>(API.TERCEROS, {
      texto: filtros.texto || undefined,
      rol: filtros.rol,
      activo: filtros.activo ?? true,
      pagina: filtros.pagina ?? 0,
      tamano: filtros.tamano ?? 20,
    });
  }

  obtenerPorId(id: number): Observable<TerceroResponse> {
    return this.get<TerceroResponse>(`${API.TERCEROS}/${id}`);
  }

  crear(request: TerceroRequest, idempotencyKey: string): Observable<TerceroResponse> {
    return this.postCommand<TerceroResponse>(API.TERCEROS, request, idempotencyKey);
  }

  actualizar(id: number, version: number, request: TerceroRequest): Observable<TerceroResponse> {
    return this.put<TerceroResponse>(`${API.TERCEROS}/${id}`, request, { version });
  }

  corregirDatosFiscales(id: number, request: DatosFiscalesRequest): Observable<TerceroResponse> {
    return this.patch<TerceroResponse>(`${API.TERCEROS}/${id}/datos-fiscales`, request);
  }

  cambiarEstado(id: number, activo: boolean, version: number): Observable<TerceroResponse> {
    return this.patch<TerceroResponse>(`${API.TERCEROS}/${id}/estado`, { activo, version });
  }
}
