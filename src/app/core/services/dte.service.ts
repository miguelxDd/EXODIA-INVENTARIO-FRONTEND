import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API } from '@core/constants';
import { DteResponse, InvalidacionRequest, PaginaResponse } from '@core/models';
import { BaseApiService } from './base-api.service';

export interface DteFilters {
  tipoDte?: string;
  estado?: string;
  fechaDesde?: string;
  fechaHasta?: string;
  sucursalId?: number;
}

@Injectable({ providedIn: 'root' })
export class DteService extends BaseApiService {
  list(page: number, size: number, filters: DteFilters = {}): Observable<PaginaResponse<DteResponse>> {
    return this.getPaginated<DteResponse>(API.DTE, { pagina: page, tamanio: size, ...filters });
  }

  getByCode(generationCode: string): Observable<DteResponse> {
    return this.get<DteResponse>(`${API.DTE}/${encodeURIComponent(generationCode)}`);
  }

  invalidate(generationCode: string, request: InvalidacionRequest): Observable<DteResponse> {
    return this.post<DteResponse>(`${API.DTE}/${encodeURIComponent(generationCode)}/invalidar`, request);
  }

  reconcile(generationCode: string): Observable<DteResponse> {
    return this.post<DteResponse>(`${API.DTE}/${encodeURIComponent(generationCode)}/conciliar`, {});
  }

  pdf(generationCode: string): Observable<Blob> {
    return this.getBlob(`${API.DTE}/${encodeURIComponent(generationCode)}/pdf`);
  }

  qr(generationCode: string): Observable<Blob> {
    return this.getBlob(`${API.DTE}/${encodeURIComponent(generationCode)}/qr`, { formato: 'svg' });
  }

  publicLink(generationCode: string): Observable<string> {
    return this.get<{ enlace: string }>(`${API.DTE}/${encodeURIComponent(generationCode)}/consulta`).pipe(map(r => r.enlace));
  }
}
