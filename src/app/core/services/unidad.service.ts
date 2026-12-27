import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  ConversionEntreUnidades, ImportacionUnidadesResponse, Magnitud, UnidadEstandarResponse, UnidadRequest, UnidadResponse,
} from '@core/models';
import { BaseApiService } from './base-api.service';

export interface UnidadFiltros {
  activo?: boolean;
  magnitud?: Magnitud;
  texto?: string;
}

@Injectable({ providedIn: 'root' })
export class UnidadService extends BaseApiService {

  listar(filtros: UnidadFiltros = {}): Observable<UnidadResponse[]> {
    return this.get<UnidadResponse[]>(API.UNIDADES, {
      activo: filtros.activo,
      magnitud: filtros.magnitud,
      texto: filtros.texto || undefined,
    });
  }

  estandar(): Observable<UnidadEstandarResponse[]> {
    return this.get<UnidadEstandarResponse[]>(API.UNIDADES_ESTANDAR);
  }

  convertir(desdeId: number, haciaId: number, cantidad: number): Observable<ConversionEntreUnidades> {
    return this.get<ConversionEntreUnidades>(`${API.UNIDADES}/conversion`, { desdeId, haciaId, cantidad });
  }

  crear(request: UnidadRequest, idempotencyKey: string): Observable<UnidadResponse> {
    return this.postCommand<UnidadResponse>(API.UNIDADES, request, idempotencyKey);
  }

  actualizar(id: number, version: number, request: UnidadRequest): Observable<UnidadResponse> {
    return this.put<UnidadResponse>(`${API.UNIDADES}/${id}`, request, { version });
  }

  cambiarEstado(id: number, activo: boolean, version: number): Observable<UnidadResponse> {
    return this.patch<UnidadResponse>(`${API.UNIDADES}/${id}/estado`, { activo, version });
  }

  importarDeInventario(): Observable<ImportacionUnidadesResponse> {
    return this.post<ImportacionUnidadesResponse>(`${API.UNIDADES}/importacion-inventario`, {});
  }
}
