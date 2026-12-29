import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import type { ConfiguracionRegional, OpcionesRegionales } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class RegionalService extends BaseApiService {
  current(): Observable<ConfiguracionRegional> {
    return this.get<ConfiguracionRegional>(API.CONFIG_REGIONAL);
  }

  options(): Observable<OpcionesRegionales> {
    return this.get<OpcionesRegionales>(`${API.CONFIG_REGIONAL}/opciones`);
  }

  update(settings: ConfiguracionRegional): Observable<ConfiguracionRegional> {
    return this.put<ConfiguracionRegional>(API.CONFIG_REGIONAL, settings);
  }
}
