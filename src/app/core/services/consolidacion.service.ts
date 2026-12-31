import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants/api.constants';
import {
  Consolidado, Eliminacion, EnvioBalanza, GrupoConsolidacion, LineaEliminacion, MapeoCuenta, MiembroGrupo,
  PropuestaEliminaciones, Publicacion,
} from '@core/models/consolidacion.model';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class ConsolidacionService extends BaseApiService {
  private readonly grupos = `${API.CONSOLIDACION}/grupos`;

  listar(): Observable<GrupoConsolidacion[]> {
    return this.get<GrupoConsolidacion[]>(this.grupos);
  }

  participaciones(): Observable<GrupoConsolidacion[]> {
    return this.get<GrupoConsolidacion[]>(`${API.CONSOLIDACION}/participaciones`);
  }

  crear(datos: { codigo: string; nombre: string; planComun: boolean }, key: string): Observable<GrupoConsolidacion> {
    return this.postCommand<GrupoConsolidacion>(this.grupos, datos, key);
  }

  obtener(id: number): Observable<GrupoConsolidacion> {
    return this.get<GrupoConsolidacion>(`${this.grupos}/${id}`);
  }

  guardarMiembro(id: number, miembro: MiembroGrupo): Observable<GrupoConsolidacion> {
    return this.put<GrupoConsolidacion>(`${this.grupos}/${id}/empresas`, miembro);
  }

  // The API answers the group, which `delete()` of the base discards.
  quitarMiembro(id: number, empresaId: number): Observable<void> {
    return this.delete(`${this.grupos}/${id}/empresas/${empresaId}`);
  }

  guardarMapeos(id: number, mapeos: MapeoCuenta[]): Observable<GrupoConsolidacion> {
    return this.put<GrupoConsolidacion>(`${this.grupos}/${id}/mapeos`, mapeos);
  }

  enviar(id: number, libroId: number, periodo: string): Observable<EnvioBalanza> {
    return this.post<EnvioBalanza>(`${this.grupos}/${id}/envios`, { libroId, periodo });
  }

  envios(id: number, periodo: string): Observable<EnvioBalanza[]> {
    return this.get<EnvioBalanza[]>(`${this.grupos}/${id}/envios`, { periodo });
  }

  consolidado(id: number, periodo: string): Observable<Consolidado> {
    return this.get<Consolidado>(`${this.grupos}/${id}/consolidado`, { periodo });
  }

  eliminaciones(id: number, periodo: string): Observable<Eliminacion[]> {
    return this.get<Eliminacion[]>(`${this.grupos}/${id}/eliminaciones`, { periodo });
  }

  proponer(id: number, periodo: string): Observable<PropuestaEliminaciones> {
    return this.post<PropuestaEliminaciones>(`${this.grupos}/${id}/eliminaciones/proponer`, { periodo });
  }

  crearEliminacion(
    id: number, datos: { periodo: string; descripcion: string; lineas: LineaEliminacion[] }, key: string,
  ): Observable<Eliminacion[]> {
    return this.postCommand<Eliminacion[]>(`${this.grupos}/${id}/eliminaciones`, datos, key);
  }

  resolver(id: number, eliminacionId: number, paso: 'aprobar' | 'rechazar'): Observable<void> {
    return this.post<void>(`${this.grupos}/${id}/eliminaciones/${eliminacionId}/${paso}`, {});
  }

  publicar(id: number, periodo: string): Observable<Publicacion> {
    return this.post<Publicacion>(`${this.grupos}/${id}/publicaciones`, { periodo });
  }

  publicaciones(id: number): Observable<Publicacion[]> {
    return this.get<Publicacion[]>(`${this.grupos}/${id}/publicaciones`);
  }

  publicacion(id: number, publicacionId: number): Observable<Publicacion> {
    return this.get<Publicacion>(`${this.grupos}/${id}/publicaciones/${publicacionId}`);
  }
}
