import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API } from '@core/constants';
import { CambioUnidadResponse, CrearCambioRequest, SimulacionCambioRequest, SimulacionCambioResponse } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class CambioUnidadService extends BaseApiService {

  simular(productoId: number, request: SimulacionCambioRequest): Observable<SimulacionCambioResponse> {
    return this.post<SimulacionCambioResponse>(`${this.ofProduct(productoId)}/simulacion`, request);
  }

  crear(productoId: number, request: CrearCambioRequest, idempotencyKey: string): Observable<CambioUnidadResponse> {
    return this.postCommand<CambioUnidadResponse>(this.ofProduct(productoId), request, idempotencyKey);
  }

  delProducto(productoId: number): Observable<CambioUnidadResponse[]> {
    return this.get<CambioUnidadResponse[]>(this.ofProduct(productoId));
  }

  obtener(cambioId: string): Observable<CambioUnidadResponse> {
    return this.get<CambioUnidadResponse>(`${API.CAMBIOS_UNIDAD}/${cambioId}`);
  }

  reanudar(cambioId: string): Observable<CambioUnidadResponse> {
    return this.post<CambioUnidadResponse>(`${API.CAMBIOS_UNIDAD}/${cambioId}/reanudar`, {});
  }

  cancelar(cambioId: string): Observable<CambioUnidadResponse> {
    return this.post<CambioUnidadResponse>(`${API.CAMBIOS_UNIDAD}/${cambioId}/cancelar`, {});
  }

  // Catalog does not return the CU number, so it is read from Inventory's side of the change.
  numeroInventario(cambioId: string): Observable<string | null> {
    return this.get<{ numero: string | null }>(`${API.CAMBIOS_UNIDAD_INVENTARIO}/${cambioId}`)
      .pipe(map(data => data.numero));
  }

  private ofProduct(productoId: number): string {
    return `${API.PRODUCTOS}/${productoId}/cambios-unidad`;
  }
}
