import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { RevisionOrden, RevisionOrdenRequest } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class RevisionOrdenService extends BaseApiService {
  listar(ordenId: number): Observable<RevisionOrden[]> {
    return this.get<RevisionOrden[]>(this.base(ordenId));
  }

  proponer(ordenId: number, request: RevisionOrdenRequest, idempotencyKey: string): Observable<RevisionOrden> {
    return this.postCommand<RevisionOrden>(this.base(ordenId), request, idempotencyKey);
  }

  aprobar(ordenId: number, id: number, version: number): Observable<RevisionOrden> {
    return this.post<RevisionOrden>(`${this.base(ordenId)}/${id}/aprobar`, { version });
  }

  rechazar(ordenId: number, id: number, version: number, motivo: string): Observable<RevisionOrden> {
    return this.post<RevisionOrden>(`${this.base(ordenId)}/${id}/rechazar`, { version, motivo });
  }

  descartar(ordenId: number, id: number, version: number, motivo: string): Observable<RevisionOrden> {
    return this.post<RevisionOrden>(`${this.base(ordenId)}/${id}/descartar`, { version, motivo });
  }

  private base(ordenId: number): string {
    return `${API.ORDENES_COMPRA}/${ordenId}/revisiones`;
  }
}
