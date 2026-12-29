import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import type {
  Alcance, CambiarAlcanceRequest, CrearUsuarioRequest, InvitacionResponse, PermisosRequest, UsuarioResponse,
} from '@core/models';
import type { EnlaceRestablecimientoResponse, SesionAbiertaResponse } from '@core/models/cuenta.model';
import { BaseApiService } from './base-api.service';

const ACCESS_PATH = '/api/v1/accesos';

@Injectable({ providedIn: 'root' })
export class UsuarioService extends BaseApiService {
  list(after = 0, limit = 50): Observable<UsuarioResponse[]> {
    return this.get<UsuarioResponse[]>(`${ACCESS_PATH}/usuarios`, { desde: after, limite: limit });
  }

  grantableModules(): Observable<string[]> {
    return this.get<string[]>(`${ACCESS_PATH}/permisos`);
  }

  create(request: CrearUsuarioRequest): Observable<UsuarioResponse> {
    return this.post<UsuarioResponse>(`${ACCESS_PATH}/usuarios`, request);
  }

  changePermissions(id: number, request: PermisosRequest): Observable<UsuarioResponse> {
    return this.put<UsuarioResponse>(`${ACCESS_PATH}/usuarios/${id}/permisos`, request);
  }

  changeScope(id: number, request: CambiarAlcanceRequest): Observable<UsuarioResponse> {
    return this.put<UsuarioResponse>(`${ACCESS_PATH}/usuarios/${id}/alcance`, request);
  }

  setActive(id: number, active: boolean): Observable<UsuarioResponse> {
    return this.patch<UsuarioResponse>(`${ACCESS_PATH}/usuarios/${id}/estado`, { activo: active });
  }

  closeSessions(id: number): Observable<void> {
    return this.delete(`${ACCESS_PATH}/usuarios/${id}/sesiones`);
  }

  sessions(id: number): Observable<SesionAbiertaResponse[]> {
    return this.get<SesionAbiertaResponse[]>(`${ACCESS_PATH}/usuarios/${id}/sesiones`);
  }

  resetLink(id: number): Observable<EnlaceRestablecimientoResponse> {
    return this.post<EnlaceRestablecimientoResponse>(`${ACCESS_PATH}/usuarios/${id}/restablecimiento`, {});
  }

  invite(username: string, email?: string, scope?: Alcance): Observable<InvitacionResponse> {
    return this.post<InvitacionResponse>(`${ACCESS_PATH}/usuarios/invitaciones`,
      { usuario: username, ...(email ? { correo: email } : {}), ...(scope ? { alcance: scope } : {}) });
  }
}
