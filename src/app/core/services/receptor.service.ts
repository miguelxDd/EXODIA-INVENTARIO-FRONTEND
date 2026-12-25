import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { PaginaResponse, ReceptorRequest, ReceptorResponse } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class ReceptorService extends BaseApiService {
  list(query: string, page: number, size: number): Observable<PaginaResponse<ReceptorResponse>> {
    return this.getPaginated<ReceptorResponse>(API.RECEPTORES, { q: query.trim() || undefined, pagina: page, tamanio: size });
  }

  create(request: ReceptorRequest): Observable<ReceptorResponse> {
    return this.post<ReceptorResponse>(API.RECEPTORES, request);
  }

  update(id: number, request: ReceptorRequest): Observable<ReceptorResponse> {
    return this.put<ReceptorResponse>(`${API.RECEPTORES}/${id}`, request);
  }

  remove(id: number): Observable<void> {
    return this.delete(`${API.RECEPTORES}/${id}`);
  }
}
