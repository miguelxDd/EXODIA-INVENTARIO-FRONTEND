import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import type { EmpresaPlataforma, PaginaResponse } from '@core/models';
import { BaseApiService } from './base-api.service';

/** Company life cycle, for the platform operator only. */
@Injectable({ providedIn: 'root' })
export class PlataformaService extends BaseApiService {
  companies(texto: string, pagina: number, tamanio: number): Observable<PaginaResponse<EmpresaPlataforma>> {
    return this.getPaginated<EmpresaPlataforma>(API.PLATAFORMA_EMPRESAS, { texto: texto || undefined, pagina, tamanio });
  }

  reactivate(id: number, motivo: string, version: number): Observable<EmpresaPlataforma> {
    return this.post<EmpresaPlataforma>(`${API.PLATAFORMA_EMPRESAS}/${id}/reactivar`, { motivo, version });
  }
}
