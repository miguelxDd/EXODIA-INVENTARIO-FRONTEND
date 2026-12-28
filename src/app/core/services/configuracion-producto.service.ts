import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { ConfiguracionProductoInventario } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class ConfiguracionProductoService extends BaseApiService {

  // Inventory creates the record with its defaults the first time it is read.
  obtener(productoId: number): Observable<ConfiguracionProductoInventario> {
    return this.get<ConfiguracionProductoInventario>(`${API.CONFIG_PRODUCTO}/${productoId}`);
  }

  guardarTolerancia(productoId: number, toleranciaMerma: number): Observable<ConfiguracionProductoInventario> {
    return this.patch<ConfiguracionProductoInventario>(`${API.CONFIG_PRODUCTO}/${productoId}`, { toleranciaMerma });
  }
}
