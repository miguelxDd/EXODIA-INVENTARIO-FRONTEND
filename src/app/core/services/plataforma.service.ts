import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import type {
  AltaEmpresaRequest, ApiResponse, Aprovisionamiento, CodigoPaso, EmpresaPlataforma, EnlaceActivacion, FichaEmpresa,
  PaginaResponse,
} from '@core/models';
import type { EstadoEmpresa } from '@core/models/tenant.model';
import { map } from 'rxjs';
import { BaseApiService } from './base-api.service';

/** Company life cycle, for the platform operator only. */
@Injectable({ providedIn: 'root' })
export class PlataformaService extends BaseApiService {
  companies(texto: string, pagina: number, tamanio: number, estado?: EstadoEmpresa):
    Observable<PaginaResponse<EmpresaPlataforma>> {
    return this.getPaginated<EmpresaPlataforma>(
      API.PLATAFORMA_EMPRESAS, { texto: texto || undefined, estado, pagina, tamanio });
  }

  file(id: number): Observable<FichaEmpresa> {
    return this.get<FichaEmpresa>(`${API.PLATAFORMA_EMPRESAS}/${id}`);
  }

  suspend(id: number, motivo: string, version: number): Observable<EmpresaPlataforma> {
    return this.post<EmpresaPlataforma>(`${API.PLATAFORMA_EMPRESAS}/${id}/suspender`, { motivo, version });
  }

  close(id: number, motivo: string, version: number, confirmacion: string): Observable<EmpresaPlataforma> {
    return this.post<EmpresaPlataforma>(`${API.PLATAFORMA_EMPRESAS}/${id}/baja`, { motivo, version, confirmacion });
  }

  create(request: AltaEmpresaRequest, idempotencyKey: string): Observable<{ id: number }> {
    return this.postCommand<{ id: number }>(API.EMPRESAS, request, idempotencyKey);
  }

  provisioning(id: number): Observable<Aprovisionamiento> {
    return this.get<Aprovisionamiento>(`${API.PLATAFORMA_EMPRESAS}/${id}/aprovisionamiento`);
  }

  retryStep(id: number, paso: CodigoPaso): Observable<Aprovisionamiento> {
    return this.post<Aprovisionamiento>(`${API.PLATAFORMA_EMPRESAS}/${id}/aprovisionamiento/pasos/${paso}/reintentar`, {});
  }

  skipStep(id: number, paso: CodigoPaso, motivo: string): Observable<Aprovisionamiento> {
    return this.post<Aprovisionamiento>(
      `${API.PLATAFORMA_EMPRESAS}/${id}/aprovisionamiento/pasos/${paso}/omitir`, { motivo });
  }

  // Accesos answers directly, so the secret never goes through Configuración.
  activationLink(id: number): Observable<EnlaceActivacion> {
    return this.http
      .post<ApiResponse<EnlaceActivacion>>(`${API.ACCESS}/plataforma/empresas/${id}/administrador/enlace`, {})
      .pipe(map(response => response.datos));
  }

  reactivate(id: number, motivo: string, version: number): Observable<EmpresaPlataforma> {
    return this.post<EmpresaPlataforma>(`${API.PLATAFORMA_EMPRESAS}/${id}/reactivar`, { motivo, version });
  }
}
