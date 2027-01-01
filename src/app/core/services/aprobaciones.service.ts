import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import type { PoliticaAprobaciones } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class AprobacionesService extends BaseApiService {
  current(): Observable<PoliticaAprobaciones> {
    return this.get<PoliticaAprobaciones>(API.CONFIG_APROBACIONES);
  }

  update(policy: PoliticaAprobaciones): Observable<PoliticaAprobaciones> {
    return this.put<PoliticaAprobaciones>(API.CONFIG_APROBACIONES, policy);
  }
}
