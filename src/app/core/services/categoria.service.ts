import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { CategoriaRequest, CategoriaResponse } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class CategoriaService extends BaseApiService {

  listar(): Observable<CategoriaResponse[]> {
    return this.get<CategoriaResponse[]>(API.CATEGORIAS);
  }

  crear(request: CategoriaRequest, idempotencyKey: string): Observable<CategoriaResponse> {
    return this.postCommand<CategoriaResponse>(API.CATEGORIAS, request, idempotencyKey);
  }

  actualizar(id: number, version: number, request: CategoriaRequest): Observable<CategoriaResponse> {
    return this.put<CategoriaResponse>(`${API.CATEGORIAS}/${id}`, request, { version });
  }

  cambiarEstado(id: number, activo: boolean, version: number): Observable<CategoriaResponse> {
    return this.patch<CategoriaResponse>(`${API.CATEGORIAS}/${id}/estado`, { activo, version });
  }
}
