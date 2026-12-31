import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants/api.constants';
import { ReintentoSincronizacion, SincronizacionPendiente, TipoSincronizacion } from '@core/models/compras-sincronizacion.model';
import { BaseApiService } from './base-api.service';

const PATH = `${API.ORDENES_COMPRA}/sincronizaciones`;

@Injectable({ providedIn: 'root' })
export class SincronizacionCompraService extends BaseApiService {
  pendientes(): Observable<SincronizacionPendiente[]> {
    return this.get<SincronizacionPendiente[]>(PATH);
  }

  reintentar(tipo: TipoSincronizacion, id: number): Observable<ReintentoSincronizacion> {
    return this.post<ReintentoSincronizacion>(`${PATH}/${tipo}/${id}/reintentar`, {});
  }
}
