import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { ScopePaging, ScopeQuery, ScopeSheet } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class ExistenciasService extends BaseApiService {
  scope(query: ScopeQuery, paging: ScopePaging): Observable<ScopeSheet> {
    return this.get<ScopeSheet>(`${API.EXISTENCIAS}/alcance`, {
      ...query,
      pagina: paging.page,
      tamano: paging.size,
      paginaProductos: paging.productPage,
      tamanoProductos: paging.productSize,
    });
  }
}
