import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { ConfirmarOrdenRequest, EmisionOrden, EstadoEmisionOrden } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class EmisionOrdenService extends BaseApiService {
  private readonly root = API.ORDENES_COMPRA;

  consultar(ordenId: number): Observable<EmisionOrden> {
    return this.get<EmisionOrden>(`${this.root}/${ordenId}/emision`);
  }

  estados(ordenIds: readonly number[]): Observable<EstadoEmisionOrden[]> {
    return this.get<EstadoEmisionOrden[]>(`${this.root}/emision-estados`, { ordenIds: ordenIds.join(',') });
  }

  enviar(ordenId: number, body: { destinatarios?: string[]; mensaje?: string }, idempotencyKey: string): Observable<unknown> {
    return this.postCommand<unknown>(`${this.root}/${ordenId}/emision/envios`, body, idempotencyKey);
  }

  confirmar(ordenId: number, body: ConfirmarOrdenRequest, idempotencyKey: string): Observable<unknown> {
    return this.postCommand<unknown>(`${this.root}/${ordenId}/emision/confirmaciones`, body, idempotencyKey);
  }

  /** The PDF of the order as it is now, or the one attached to a past sending. */
  pdf(ordenId: number, envioId?: number): Observable<Blob> {
    return this.getBlob(envioId ? `${this.root}/${ordenId}/emision/envios/${envioId}/pdf` : `${this.root}/${ordenId}/pdf`);
  }
}
