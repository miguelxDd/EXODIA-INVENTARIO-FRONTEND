import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import type {
  AccionEfectiva, ActualizarRolRequest, ApiResponse, CambiosFiltros, CambiosPagina, CrearRolRequest, PermisoAdicionalRequest, Rol, RolDetalle,
  ServicioAcciones, SimulacionRol, SimulacionUsuario, UsuarioDeRol, UsuarioResponse,
} from '@core/models';
import { BaseApiService } from './base-api.service';

const ACCESS_PATH = '/api/v1/accesos';

/** Company roles, their assignment to members and the trail of those changes. */
@Injectable({ providedIn: 'root' })
export class RolService extends BaseApiService {
  catalog(): Observable<ServicioAcciones[]> {
    return this.get<ServicioAcciones[]>(`${ACCESS_PATH}/acciones`);
  }

  list(includeInactive = false): Observable<Rol[]> {
    return this.get<Rol[]>(`${ACCESS_PATH}/roles`, { inactivos: includeInactive });
  }

  one(id: number): Observable<RolDetalle> {
    return this.get<RolDetalle>(`${ACCESS_PATH}/roles/${id}`);
  }

  create(request: CrearRolRequest): Observable<RolDetalle> {
    return this.post<RolDetalle>(`${ACCESS_PATH}/roles`, request);
  }

  update(id: number, version: number, request: ActualizarRolRequest): Observable<RolDetalle> {
    return this.put<RolDetalle>(`${ACCESS_PATH}/roles/${id}`, request, { version });
  }

  setActive(id: number, version: number, active: boolean): Observable<RolDetalle> {
    return this.patch<RolDetalle>(`${ACCESS_PATH}/roles/${id}/estado`, { activo: active }, { version });
  }

  simulate(id: number, actions: string[]): Observable<SimulacionRol> {
    return this.post<SimulacionRol>(`${ACCESS_PATH}/roles/${id}/simulacion`, { acciones: actions });
  }

  members(id: number): Observable<UsuarioDeRol[]> {
    return this.get<UsuarioDeRol[]>(`${ACCESS_PATH}/roles/${id}/usuarios`);
  }

  assign(userId: number, roles: number[], closeSessions: boolean | null): Observable<UsuarioResponse> {
    return this.put<UsuarioResponse>(`${ACCESS_PATH}/usuarios/${userId}/roles`, { roles, cerrarSesiones: closeSessions });
  }

  simulateUser(userId: number, roles: number[], closeSessions: boolean | null): Observable<SimulacionUsuario> {
    return this.post<SimulacionUsuario>(
      `${ACCESS_PATH}/usuarios/${userId}/roles/simulacion`, { roles, cerrarSesiones: closeSessions });
  }

  userActions(userId: number): Observable<AccionEfectiva[]> {
    return this.get<AccionEfectiva[]>(`${ACCESS_PATH}/usuarios/${userId}/acciones`);
  }

  grantExtra(userId: number, request: PermisoAdicionalRequest): Observable<AccionEfectiva[]> {
    return this.post<AccionEfectiva[]>(`${ACCESS_PATH}/usuarios/${userId}/permisos-adicionales`, request);
  }

  removeExtra(userId: number, action: string): Observable<AccionEfectiva[]> {
    return this.http
      .delete<ApiResponse<AccionEfectiva[]>>(this.url(`${ACCESS_PATH}/usuarios/${userId}/permisos-adicionales/${encodeURIComponent(action)}`))
      .pipe(map(response => response.datos));
  }

  changes(filters: CambiosFiltros): Observable<CambiosPagina> {
    return this.get<CambiosPagina>(`${ACCESS_PATH}/auditoria/cambios`, { ...filters });
  }
}
