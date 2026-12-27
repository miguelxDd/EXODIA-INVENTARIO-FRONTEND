import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  CantidadBaseResponse, EquivalenciasProductoResponse, OpcionUnidad, PresentacionRequest, PresentacionResponse,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class PresentacionService extends BaseApiService {

  listar(productoId: number): Observable<PresentacionResponse[]> {
    return this.get<PresentacionResponse[]>(this.base(productoId));
  }

  crear(productoId: number, request: PresentacionRequest, idempotencyKey: string): Observable<PresentacionResponse> {
    return this.postCommand<PresentacionResponse>(this.base(productoId), request, idempotencyKey);
  }

  actualizar(actual: PresentacionResponse, request: PresentacionRequest): Observable<PresentacionResponse> {
    return this.put<PresentacionResponse>(`${this.base(actual.productoId)}/${actual.id}`, request, { version: actual.version });
  }

  cambiarEstado(actual: PresentacionResponse, activo: boolean): Observable<PresentacionResponse> {
    return this.patch<PresentacionResponse>(`${this.base(actual.productoId)}/${actual.id}/estado`,
      { activo, version: actual.version });
  }

  equivalencias(productoId: number): Observable<EquivalenciasProductoResponse> {
    return this.get<EquivalenciasProductoResponse>(`${API.PRODUCTOS}/${productoId}/equivalencias`);
  }

  convertir(productoId: number, cantidad: number, opcion: OpcionUnidad): Observable<CantidadBaseResponse> {
    return this.get<CantidadBaseResponse>(`${API.PRODUCTOS}/${productoId}/conversion`, {
      cantidad,
      unidadId: opcion.unidadId ?? undefined,
      presentacionId: opcion.presentacionId ?? undefined,
    });
  }

  private base(productoId: number): string {
    return `${API.PRODUCTOS}/${productoId}/presentaciones`;
  }
}
