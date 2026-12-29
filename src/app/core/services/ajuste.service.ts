import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { AjusteResponse, CrearAjusteRequest, MotivoAjuste, PaginaResponse, CrearMotivoAjusteRequest, ActualizarMotivoAjusteRequest, DocumentFilters } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class AjusteService extends BaseApiService {

  listar(pagina = 0, tamanio = 20, filtros: DocumentFilters = {}): Observable<PaginaResponse<AjusteResponse>> {
    return this.getPaginated<AjusteResponse>(API.AJUSTES, { ...filtros, pagina, tamanio });
  }

  motivos(incluirInactivos = false): Observable<MotivoAjuste[]> {
    return this.get<MotivoAjuste[]>(API.MOTIVOS_AJUSTE, incluirInactivos ? { incluirInactivos } : undefined);
  }

  crearMotivo(request: CrearMotivoAjusteRequest): Observable<MotivoAjuste> {
    return this.post<MotivoAjuste>(API.MOTIVOS_AJUSTE, request);
  }

  actualizarMotivo(id: number, request: ActualizarMotivoAjusteRequest): Observable<MotivoAjuste> {
    return this.patch<MotivoAjuste>(`${API.MOTIVOS_AJUSTE}/${id}`, request);
  }

  desactivarMotivo(id: number): Observable<void> {
    return this.delete(`${API.MOTIVOS_AJUSTE}/${id}/desactivar`);
  }

  reactivarMotivo(id: number): Observable<MotivoAjuste> {
    return this.patch<MotivoAjuste>(`${API.MOTIVOS_AJUSTE}/${id}/reactivar`);
  }

  obtenerPorId(id: number): Observable<AjusteResponse> {
    return this.get<AjusteResponse>(`${API.AJUSTES}/${id}`);
  }

  aprobar(id: number, version: number): Observable<AjusteResponse> {
    return this.patch<AjusteResponse>(`${API.AJUSTES}/${id}/aprobar`, { version });
  }

  rechazar(id: number, version: number, motivo: string): Observable<AjusteResponse> {
    return this.patch<AjusteResponse>(`${API.AJUSTES}/${id}/rechazar`, { version, motivo });
  }

  crear(request: CrearAjusteRequest, idempotencyKey: string = crypto.randomUUID()): Observable<AjusteResponse> {
    return this.postCommand<AjusteResponse>(API.AJUSTES, request, idempotencyKey);
  }
}
