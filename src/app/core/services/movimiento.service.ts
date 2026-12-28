import { ConvertirContenedorRequest, ConversionContenedorResponse } from '@core/models';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  MovimientoBloqueResponse, MovimientoContenedorResponse, MoverContenedorRequest, MoverEnBloqueRequest, OperacionContenedorRequest,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class MovimientoService extends BaseApiService {

  mover(contenedorId: number, request: MoverContenedorRequest): Observable<MovimientoContenedorResponse> {
    return this.post<MovimientoContenedorResponse>(
      `${API.MOVIMIENTOS}/${contenedorId}/mover`, request);
  }

  enviarAStandby(contenedorId: number, request?: OperacionContenedorRequest): Observable<MovimientoContenedorResponse> {
    return this.post<MovimientoContenedorResponse>(
      `${API.MOVIMIENTOS}/${contenedorId}/enviar-standby`, request ?? {});
  }

  sacarDeStandby(contenedorId: number, request: MoverContenedorRequest): Observable<MovimientoContenedorResponse> {
    return this.post<MovimientoContenedorResponse>(
      `${API.MOVIMIENTOS}/${contenedorId}/sacar-standby`, request);
  }

  moverEnBloque(request: MoverEnBloqueRequest, idempotencyKey: string): Observable<MovimientoBloqueResponse> {
    return this.postCommand<MovimientoBloqueResponse>(API.MOVIMIENTOS_BLOQUE, request, idempotencyKey);
  }

  /** Splits or groups a container into another unit. */
  convertir(request: ConvertirContenedorRequest): Observable<ConversionContenedorResponse> {
    return this.post<ConversionContenedorResponse>(API.CONVERSION_INVENTARIO, request);
  }
}
