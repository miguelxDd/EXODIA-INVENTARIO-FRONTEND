import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import type { ApiResponse } from '@core/models';
import type { ActivacionPendiente, CuentaResponse, EnrolamientoMfaResponse, SesionAbiertaResponse } from '@core/models/cuenta.model';
import { BaseApiService } from './base-api.service';

const ACCESS_PATH = '/api/v1/accesos';
const ACCOUNT_PATH = `${ACCESS_PATH}/cuenta`;

/** Own account and password recovery. Secrets travel in the body only and are never kept here. */
@Injectable({ providedIn: 'root' })
export class CuentaService extends BaseApiService {
  account(): Observable<CuentaResponse> {
    return this.get<CuentaResponse>(ACCOUNT_PATH);
  }

  rename(nombre: string): Observable<CuentaResponse> {
    return this.put<CuentaResponse>(ACCOUNT_PATH, { nombre });
  }

  requestEmailCode(correo: string, clave: string): Observable<void> {
    return this.http.post<void>(this.url(`${ACCOUNT_PATH}/correo`), { correo, clave });
  }

  verifyEmail(codigo: string): Observable<void> {
    return this.http.post<void>(this.url(`${ACCOUNT_PATH}/correo/verificacion`), { codigo });
  }

  enrollMfa(clave: string): Observable<EnrolamientoMfaResponse> {
    return this.post<EnrolamientoMfaResponse>(`${ACCOUNT_PATH}/mfa/enrolamiento`, { clave });
  }

  confirmMfa(codigo: string): Observable<string[]> {
    return this.post<{ codigosRecuperacion: string[] }>(`${ACCOUNT_PATH}/mfa/confirmacion`, { codigo })
      .pipe(map(data => data.codigosRecuperacion));
  }

  renewRecoveryCodes(codigo: string): Observable<string[]> {
    return this.post<{ codigosRecuperacion: string[] }>(`${ACCOUNT_PATH}/mfa/codigos-recuperacion`, { codigo })
      .pipe(map(data => data.codigosRecuperacion));
  }

  disableMfa(clave: string, codigo: string): Observable<void> {
    return this.http.delete<void>(this.url(`${ACCOUNT_PATH}/mfa`), { body: { clave, codigo } });
  }

  sessions(): Observable<SesionAbiertaResponse[]> {
    return this.get<SesionAbiertaResponse[]>(`${ACCOUNT_PATH}/sesiones`);
  }

  closeSession(id: string): Observable<void> {
    return this.delete(`${ACCOUNT_PATH}/sesiones/${id}`);
  }

  closeSessions(keepCurrent: boolean): Observable<void> {
    return this.delete(`${ACCOUNT_PATH}/sesiones?conservarActual=${keepCurrent}`);
  }

  requestRecovery(identificador: string): Observable<void> {
    return this.http.post<void>(this.url(`${ACCESS_PATH}/recuperacion`), { identificador });
  }

  lookupActivation(token: string): Observable<ActivacionPendiente> {
    return this.http.post<ApiResponse<ActivacionPendiente>>(this.url(`${ACCESS_PATH}/activaciones/consulta`), { token })
      .pipe(map(response => response.datos));
  }

  activate(token: string, clave: string): Observable<void> {
    return this.http.post<void>(this.url(`${ACCESS_PATH}/activaciones/aceptar`), { token, clave });
  }

  confirmRecovery(token: string, nueva: string, codigoMfa?: string): Observable<void> {
    return this.http.post<void>(this.url(`${ACCESS_PATH}/recuperacion/confirmacion`),
      { token, nueva, ...(codigoMfa ? { codigoMfa } : {}) });
  }
}
