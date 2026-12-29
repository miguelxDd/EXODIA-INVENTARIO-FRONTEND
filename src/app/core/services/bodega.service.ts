import { Injectable } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { API } from '@core/constants';
import { BodegaOpcion, BodegaPendiente, BodegaResponse, CrearBodegaRequest, ActualizarBodegaRequest } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class BodegaService extends BaseApiService {

  /**
   * Active warehouses of the company. Filtering by the head office also returns those without a branch.
   * With a filter the server answers 503 INV-SUC-003 if it cannot read the branches.
   */
  listar(sucursalId?: number): Observable<BodegaResponse[]> {
    return this.get<BodegaResponse[]>(API.BODEGAS, { sucursalId });
  }

  /** Warehouses within the scope of the session; an Inventory without that route answers with the plain list. */
  opciones(destinoTraslado = false): Observable<BodegaOpcion[]> {
    const params = destinoTraslado ? { destinoTraslado } : undefined;
    return this.get<BodegaOpcion[]>(API.BODEGAS_OPCIONES, params).pipe(catchError(error => {
      const status = (error as { status?: number }).status;
      if (status !== 404 && status !== 403) return throwError(() => error);
      return this.listar().pipe(map(list => list.map(b => ({
        id: b.id, codigo: b.codigo, nombre: b.nombre, sucursalId: b.sucursal?.id ?? null,
      }))));
    }));
  }

  /** Every warehouse, ignoring the active branch: only for whoever assigns scopes and reaches the whole company. */
  opcionesParaAlcance(): Observable<BodegaOpcion[]> {
    return this.get<BodegaOpcion[]>(API.BODEGAS_OPCIONES, { paraAlcance: true });
  }

  obtenerPorId(id: number): Observable<BodegaResponse> {
    return this.get<BodegaResponse>(`${API.BODEGAS}/${id}`);
  }

  crear(request: CrearBodegaRequest): Observable<BodegaResponse> {
    return this.post<BodegaResponse>(API.BODEGAS, request);
  }

  actualizar(id: number, request: ActualizarBodegaRequest): Observable<BodegaResponse> {
    return this.patch<BodegaResponse>(`${API.BODEGAS}/${id}`, request);
  }

  /** Warehouses still without a branch, inactive ones included. */
  sucursalPendiente(): Observable<BodegaPendiente[]> {
    return this.get<BodegaPendiente[]>(`${API.BODEGAS}/sucursal-pendiente`);
  }

  asignarSucursal(id: number, sucursalId: number): Observable<BodegaResponse> {
    return this.post<BodegaResponse>(`${API.BODEGAS}/${id}/sucursal`, { sucursalId });
  }

  desactivar(id: number): Observable<void> {
    return this.delete(`${API.BODEGAS}/${id}/desactivar`);
  }
}
