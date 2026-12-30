import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { CanalVenta, CanalVentaCambio, ListaPrecios, ListaPreciosCambio, PrecioAplicable, PrecioAplicableFiltros } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class ListaPreciosService extends BaseApiService {
  listas(): Observable<ListaPrecios[]> {
    return this.get<ListaPrecios[]>(`${API.VENTAS}/listas-precios`);
  }

  crearLista(body: ListaPreciosCambio, idempotencyKey: string): Observable<ListaPrecios> {
    return this.postCommand<ListaPrecios>(`${API.VENTAS}/listas-precios`, body, idempotencyKey);
  }

  actualizarLista(id: number, version: number, body: ListaPreciosCambio): Observable<ListaPrecios> {
    return this.put<ListaPrecios>(`${API.VENTAS}/listas-precios/${id}`, body, { version });
  }

  canales(): Observable<CanalVenta[]> {
    return this.get<CanalVenta[]>(`${API.VENTAS}/canales`);
  }

  crearCanal(body: CanalVentaCambio): Observable<CanalVenta> {
    return this.post<CanalVenta>(`${API.VENTAS}/canales`, body);
  }

  actualizarCanal(id: number, version: number, body: CanalVentaCambio): Observable<CanalVenta> {
    return this.put<CanalVenta>(`${API.VENTAS}/canales/${id}`, body, { version });
  }

  aplicable(filtros: PrecioAplicableFiltros): Observable<PrecioAplicable> {
    return this.get<PrecioAplicable>(`${API.VENTAS}/precios/aplicable`, {
      productoId: filtros.productoId,
      unidadId: filtros.unidadId ?? undefined,
      presentacionId: filtros.presentacionId ?? undefined,
      clienteId: filtros.clienteId ?? undefined,
      canal: filtros.canal ?? undefined,
      sucursalId: filtros.sucursalId ?? undefined,
      cantidad: filtros.cantidad ?? undefined,
      tipoDocumento: filtros.tipoDocumento,
      fecha: filtros.fecha,
    });
  }
}
