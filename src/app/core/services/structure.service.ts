import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  ActualizarNodoRequest, CrearNodoRequest, CrearUbicacionEnNodoRequest, GeneracionEstructuraResponse,
  GenerarEstructuraRequest, NodoArbolResponse, NodoDetalleResponse, NodoResponse, UbicacionResponse,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class StructureService extends BaseApiService {
  tree(bodegaId: number, includeInactive = false): Observable<NodoArbolResponse[]> {
    return this.get<NodoArbolResponse[]>(`${API.ESTRUCTURA}/bodegas/${bodegaId}/arbol`, { incluirInactivos: includeInactive });
  }

  detail(nodeId: number): Observable<NodoDetalleResponse> {
    return this.get<NodoDetalleResponse>(`${API.ESTRUCTURA}/nodos/${nodeId}`);
  }

  locations(nodeId: number, descendants: boolean): Observable<UbicacionResponse[]> {
    return this.get<UbicacionResponse[]>(`${API.ESTRUCTURA}/nodos/${nodeId}/ubicaciones`, { descendientes: descendants });
  }

  createNode(request: CrearNodoRequest): Observable<NodoResponse> {
    return this.post<NodoResponse>(`${API.ESTRUCTURA}/nodos`, request);
  }

  updateNode(nodeId: number, request: ActualizarNodoRequest): Observable<NodoResponse> {
    return this.patch<NodoResponse>(`${API.ESTRUCTURA}/nodos/${nodeId}`, request);
  }

  deactivateNode(nodeId: number): Observable<void> {
    return this.delete(`${API.ESTRUCTURA}/nodos/${nodeId}`);
  }

  createLocation(nodeId: number, request: CrearUbicacionEnNodoRequest): Observable<UbicacionResponse> {
    return this.post<UbicacionResponse>(`${API.ESTRUCTURA}/nodos/${nodeId}/ubicaciones`, request);
  }

  // A simulation neither creates anything nor needs a key; the real run requires one.
  simulate(bodegaId: number, request: GenerarEstructuraRequest): Observable<GeneracionEstructuraResponse> {
    return this.post<GeneracionEstructuraResponse>(this.generationPath(bodegaId), { ...request, simular: true });
  }

  generate(bodegaId: number, request: GenerarEstructuraRequest, idempotencyKey: string): Observable<GeneracionEstructuraResponse> {
    return this.postCommand<GeneracionEstructuraResponse>(this.generationPath(bodegaId), { ...request, simular: false }, idempotencyKey);
  }

  private generationPath(bodegaId: number): string {
    return `${API.ESTRUCTURA}/bodegas/${bodegaId}/generaciones`;
  }
}
