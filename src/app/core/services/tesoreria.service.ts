import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import type { CuentaFinanciera } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class TesoreriaService extends BaseApiService {
  cuentas(): Observable<CuentaFinanciera[]> {
    return this.get(`${API.TESORERIA}/cuentas`);
  }
}
