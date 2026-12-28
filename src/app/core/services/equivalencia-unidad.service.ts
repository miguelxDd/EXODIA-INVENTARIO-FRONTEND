import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  CrearEquivalenciaRequest, EquivalenciaUnidadResponse, ImportacionEquivalenciasResponse, OperacionEquivalencia,
  ReglaInventario,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class EquivalenciaUnidadService extends BaseApiService {

  listar(filtros: { productoId?: number; generales?: boolean; activo?: boolean }): Observable<EquivalenciaUnidadResponse[]> {
    return this.get<EquivalenciaUnidadResponse[]>(API.EQUIVALENCIAS_UNIDAD, { ...filtros });
  }

  crear(request: CrearEquivalenciaRequest, idempotencyKey: string): Observable<EquivalenciaUnidadResponse> {
    return this.postCommand<EquivalenciaUnidadResponse>(API.EQUIVALENCIAS_UNIDAD, request, idempotencyKey);
  }

  actualizar(actual: EquivalenciaUnidadResponse, factor: number, operacion: OperacionEquivalencia):
      Observable<EquivalenciaUnidadResponse> {
    return this.put<EquivalenciaUnidadResponse>(`${API.EQUIVALENCIAS_UNIDAD}/${actual.id}`,
      { factor, operacion }, { version: actual.version });
  }

  cambiarEstado(actual: EquivalenciaUnidadResponse, activo: boolean): Observable<EquivalenciaUnidadResponse> {
    return this.patch<EquivalenciaUnidadResponse>(`${API.EQUIVALENCIAS_UNIDAD}/${actual.id}/estado`,
      { activo, version: actual.version });
  }

  importarDeInventario(): Observable<ImportacionEquivalenciasResponse> {
    return this.post<ImportacionEquivalenciasResponse>(`${API.EQUIVALENCIAS_UNIDAD}/importacion-inventario`, {});
  }

  reglasDeInventario(): Observable<ReglaInventario[]> {
    return this.get<ReglaInventario[]>(API.CONVERSIONES_UNIDAD, { incluirInactivas: true });
  }
}
