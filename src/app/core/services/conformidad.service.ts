import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { ComprasPagina, Conformidad, ConformidadRequest, EstadoConformidad } from '@core/models';
import { BaseApiService } from './base-api.service';

export interface FiltroConformidades {
  ordenId?: number;
  estado?: EstadoConformidad | null;
  pagina?: number;
  tamano?: number;
}

@Injectable({ providedIn: 'root' })
export class ConformidadService extends BaseApiService {
  listar({ ordenId, estado, pagina = 0, tamano = 20 }: FiltroConformidades): Observable<ComprasPagina<Conformidad>> {
    return this.get<ComprasPagina<Conformidad>>(API.CONFORMIDADES, { ordenId, estado: estado ?? undefined, pagina, tamano });
  }

  registrar(request: ConformidadRequest, idempotencyKey: string): Observable<Conformidad> {
    return this.postCommand<Conformidad>(API.CONFORMIDADES, request, idempotencyKey);
  }

  aprobar(id: number, version: number): Observable<Conformidad> {
    return this.post<Conformidad>(`${API.CONFORMIDADES}/${id}/aprobar`, { version });
  }

  rechazar(id: number, version: number, motivo: string): Observable<Conformidad> {
    return this.post<Conformidad>(`${API.CONFORMIDADES}/${id}/rechazar`, { version, motivo });
  }

  anular(id: number, version: number, motivo: string): Observable<Conformidad> {
    return this.post<Conformidad>(`${API.CONFORMIDADES}/${id}/anular`, { version, motivo });
  }
}
