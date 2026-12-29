import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  CalculoOrden, ComprasPagina, OrdenCompra, OrdenCompraRequest, OrdenCompraResumen, OrdenesCompraFiltros,
  RecepcionOrden,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class OrdenCompraService extends BaseApiService {

  listar(filtros: OrdenesCompraFiltros = {}): Observable<ComprasPagina<OrdenCompraResumen>> {
    return this.get<ComprasPagina<OrdenCompraResumen>>(API.ORDENES_COMPRA, {
      estado: filtros.estado ?? undefined,
      proveedorId: filtros.proveedorId ?? undefined,
      sucursalId: filtros.sucursalId ?? undefined,
      pagina: filtros.pagina ?? 0,
      tamano: filtros.tamano ?? 20,
    });
  }

  obtener(id: number): Observable<OrdenCompra> {
    return this.get<OrdenCompra>(`${API.ORDENES_COMPRA}/${id}`);
  }

  crear(request: OrdenCompraRequest, idempotencyKey: string): Observable<OrdenCompra> {
    return this.postCommand<OrdenCompra>(API.ORDENES_COMPRA, request, idempotencyKey);
  }

  actualizar(id: number, version: number, request: OrdenCompraRequest): Observable<OrdenCompra> {
    return this.put<OrdenCompra>(`${API.ORDENES_COMPRA}/${id}`, request, { version });
  }

  calcular(request: OrdenCompraRequest): Observable<CalculoOrden> {
    return this.post<CalculoOrden>(`${API.ORDENES_COMPRA}/calculo`, request);
  }

  aprobar(id: number): Observable<OrdenCompra> {
    return this.post<OrdenCompra>(`${API.ORDENES_COMPRA}/${id}/aprobar`, {});
  }

  cancelar(id: number): Observable<OrdenCompra> {
    return this.post<OrdenCompra>(`${API.ORDENES_COMPRA}/${id}/cancelar`, {});
  }

  cerrar(id: number, version: number, motivo: string): Observable<OrdenCompra> {
    return this.post<OrdenCompra>(`${API.ORDENES_COMPRA}/${id}/cerrar?version=${version}`, { motivo });
  }

  pendientes(id: number): Observable<RecepcionOrden[]> {
    return this.get<RecepcionOrden[]>(`${API.ORDENES_COMPRA}/${id}/recepciones-pendientes`);
  }

  reintentar(id: number): Observable<RecepcionOrden[]> {
    return this.post<RecepcionOrden[]>(`${API.ORDENES_COMPRA}/${id}/recepciones-pendientes/reintentar`, {});
  }
}
