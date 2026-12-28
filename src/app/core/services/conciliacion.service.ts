import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { ConciliacionResponse } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class ConciliacionService extends BaseApiService {

  cuadrar(): Observable<ConciliacionResponse> {
    return this.get<ConciliacionResponse>(API.CONCILIACION);
  }

  /** Also records the outbox event when there are differences. */
  cuadrarYAvisar(): Observable<ConciliacionResponse> {
    return this.post<ConciliacionResponse>(`${API.CONCILIACION}/ejecuciones`, {});
  }
}
