import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API } from '@core/constants';
import { ActaInspeccionRequest, CriterioInspeccion, EstadoInspeccion, InspeccionRecepcion, ReglaInspeccion } from '@core/models';
import { BaseApiService } from './base-api.service';

const RULES = `${API.POLITICA_COMPRAS}/reglas-inspeccion`;

@Injectable({ providedIn: 'root' })
export class InspeccionService extends BaseApiService {
  private readonly root = API.INSPECCIONES;

  listar(estado: EstadoInspeccion | null, ordenId?: number): Observable<InspeccionRecepcion[]> {
    return this.get<InspeccionRecepcion[]>(this.root, { estado: estado ?? undefined, ordenId });
  }

  obtener(id: number): Observable<InspeccionRecepcion> {
    return this.get<InspeccionRecepcion>(`${this.root}/${id}`);
  }

  registrarActa(id: number, request: ActaInspeccionRequest, idempotencyKey: string): Observable<InspeccionRecepcion> {
    return this.postCommand<InspeccionRecepcion>(`${this.root}/${id}/actas`, request, idempotencyKey);
  }

  devolver(id: number, version: number): Observable<InspeccionRecepcion> {
    return this.post<InspeccionRecepcion>(`${this.root}/${id}/devolucion?version=${version}`, {});
  }

  autorizarReposicion(id: number, version: number): Observable<InspeccionRecepcion> {
    return this.post<InspeccionRecepcion>(`${this.root}/${id}/reposicion?version=${version}`, {});
  }

  evidencia(id: number, actaId: number): Observable<Blob> {
    return this.getBlob(`${this.root}/${id}/actas/${actaId}/evidencia`);
  }

  reglas(): Observable<ReglaInspeccion[]> {
    return this.get<ReglaInspeccion[]>(RULES);
  }

  agregarRegla(criterio: CriterioInspeccion, referenciaId: number, motivo?: string): Observable<ReglaInspeccion> {
    return this.post<ReglaInspeccion>(RULES, { criterio, referenciaId, ...(motivo ? { motivo } : {}) });
  }

  quitarRegla(id: number): Observable<void> {
    return this.delete(`${RULES}/${id}`);
  }

  /** Products of the order that enter quarantine when received. */
  productosAInspeccionar(ordenId: number): Observable<number[]> {
    return this.get<{ productos: number[] }>(`${API.ORDENES_COMPRA}/${ordenId}/inspeccion`).pipe(map(r => r.productos));
  }
}
