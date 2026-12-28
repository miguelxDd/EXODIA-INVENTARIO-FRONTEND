import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { SalidaVenta } from '@core/models';
import { BaseApiService } from './base-api.service';

/** What Inventory took out for a sale, container by container. */
@Injectable({ providedIn: 'root' })
export class SalidaVentaService extends BaseApiService {
  consultar(ventaId: number): Observable<SalidaVenta> {
    return this.get<SalidaVenta>(`${API.VENTAS_AJUSTE}/salidas/${ventaId}`);
  }
}
