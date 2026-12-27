import { HttpContext } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API } from '@core/constants/api.constants';
import type { ApiResponse } from '@core/models/api-response.model';
import type {
  Aviso, Envio, EnvioFiltros, EventoFallido, PaginaNotificaciones, Plantilla, PlantillaNueva, Preferencia,
  PreferenciaCambio, Regla, ReglaDestinatarios, Remitente, RemitenteCambio, ReprocesoEventos, TextoPlantilla,
  TipoEvento, VistaPreviaPlantilla,
} from '@core/models/notificaciones.model';
import { BACKGROUND_REQUEST } from '@core/utils/http-context';
import { BaseApiService } from './base-api.service';

const BASE = API.NOTIFICACIONES;

@Injectable({ providedIn: 'root' })
export class NotificacionService extends BaseApiService {

  bandeja(soloNoLeidas: boolean, pagina: number, tamano: number): Observable<PaginaNotificaciones<Aviso>> {
    return this.get(`${BASE}/bandeja`, { soloNoLeidas, pagina, tamano });
  }

  noLeidas(): Observable<number> {
    return this.http.get<ApiResponse<{ total: number }>>(this.url(`${BASE}/bandeja/no-leidas`), {
      context: new HttpContext().set(BACKGROUND_REQUEST, true),
    }).pipe(map(response => response.datos.total));
  }

  marcarLeida(id: number): Observable<void> {
    return this.post(`${BASE}/bandeja/${id}/leida`, null);
  }

  marcarTodas(): Observable<void> {
    return this.post(`${BASE}/bandeja/leidas`, null);
  }

  preferencias(): Observable<Preferencia[]> {
    return this.get(`${BASE}/preferencias`);
  }

  guardarPreferencias(preferencias: PreferenciaCambio[]): Observable<Preferencia[]> {
    return this.put(`${BASE}/preferencias`, { preferencias });
  }

  tipos(): Observable<TipoEvento[]> {
    return this.get(`${BASE}/plantillas/tipos`);
  }

  plantillas(pagina: number, tamano: number): Observable<PaginaNotificaciones<Plantilla>> {
    return this.get(`${BASE}/plantillas`, { pagina, tamano });
  }

  crearPlantilla(plantilla: PlantillaNueva): Observable<Plantilla> {
    return this.post(`${BASE}/plantillas`, plantilla);
  }

  actualizarPlantilla(id: number, version: number, texto: TextoPlantilla): Observable<Plantilla> {
    return this.put(`${BASE}/plantillas/${id}`, texto, { version });
  }

  eliminarPlantilla(id: number, version: number): Observable<void> {
    return this.delete(`${BASE}/plantillas/${id}?version=${version}`);
  }

  vistaPrevia(plantilla: PlantillaNueva): Observable<VistaPreviaPlantilla> {
    return this.post(`${BASE}/plantillas/vista-previa`, plantilla);
  }

  reglas(): Observable<Regla[]> {
    return this.get(`${BASE}/reglas`);
  }

  guardarRegla(tipoEvento: string, version: number | null, regla: ReglaDestinatarios): Observable<Regla> {
    return this.put(`${BASE}/reglas/${encodeURIComponent(tipoEvento)}`, regla, { version: version ?? undefined });
  }

  restablecerRegla(tipoEvento: string, version: number): Observable<Regla> {
    const url = this.url(`${BASE}/reglas/${encodeURIComponent(tipoEvento)}?version=${version}`);
    return this.http.delete<ApiResponse<Regla>>(url).pipe(map(response => response.datos));
  }

  remitente(): Observable<Remitente> {
    return this.get(`${BASE}/remitente`);
  }

  guardarRemitente(version: number | null, cambio: RemitenteCambio): Observable<Remitente> {
    return this.put(`${BASE}/remitente`, cambio, { version: version ?? undefined });
  }

  sincronizarMarca(): Observable<Remitente> {
    return this.post(`${BASE}/remitente/marca`, null);
  }

  probarCorreo(correo: string): Observable<Envio> {
    return this.post(`${BASE}/remitente/prueba`, { correo });
  }

  envios(filtros: EnvioFiltros): Observable<PaginaNotificaciones<Envio>> {
    return this.get(`${BASE}/envios`, { ...filtros });
  }

  envio(id: number): Observable<Envio> {
    return this.get(`${BASE}/envios/${id}`);
  }

  reenviar(id: number, version: number): Observable<Envio> {
    return this.post(`${BASE}/envios/${id}/reenviar?version=${version}`, null);
  }

  cerrarEnvio(id: number, version: number, motivo: string): Observable<Envio> {
    return this.post(`${BASE}/envios/${id}/cerrar?version=${version}`, { motivo });
  }

  eventosFallidos(pagina: number, tamano: number): Observable<PaginaNotificaciones<EventoFallido>> {
    return this.get(`${BASE}/eventos-fallidos`, { pagina, tamano });
  }

  reprocesar(solicitud: ReprocesoEventos): Observable<{ reprocesados: number }> {
    return this.post(`${BASE}/eventos-fallidos/reprocesar`, solicitud);
  }

  descartarEvento(eventoId: string, motivo: string): Observable<void> {
    // HttpParams leaves «+» unencoded and the server would read it as a space.
    const query = new URLSearchParams({ motivo });
    return this.http.delete<void>(this.url(`${BASE}/eventos-fallidos/${encodeURIComponent(eventoId)}?${query}`));
  }
}
