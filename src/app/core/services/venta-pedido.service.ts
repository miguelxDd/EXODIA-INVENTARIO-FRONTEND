import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  CotizacionVentaRequest, EntregaLineaRequest, PedidoVenta, PedidoVentaResumen, PedidosVentaFiltros, VentasPagina,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class PedidoVentaService extends BaseApiService {
  private readonly path = `${API.VENTAS}/pedidos`;

  listar(filtros: PedidosVentaFiltros = {}): Observable<VentasPagina<PedidoVentaResumen>> {
    return this.get<VentasPagina<PedidoVentaResumen>>(this.path, {
      estado: filtros.estado ?? undefined,
      clienteId: filtros.clienteId ?? undefined,
      q: filtros.q?.trim() || undefined,
      pagina: filtros.pagina ?? 0,
      tamano: filtros.tamano ?? 20,
    });
  }

  obtener(id: number): Observable<PedidoVenta> {
    return this.get<PedidoVenta>(`${this.path}/${id}`);
  }

  crear(request: CotizacionVentaRequest, idempotencyKey: string): Observable<PedidoVenta> {
    return this.postCommand<PedidoVenta>(this.path, request, idempotencyKey);
  }

  actualizar(id: number, version: number, request: CotizacionVentaRequest): Observable<PedidoVenta> {
    return this.put<PedidoVenta>(`${this.path}/${id}`, request, { version });
  }

  // Repeating it only reserves what is missing.
  confirmar(id: number): Observable<PedidoVenta> {
    return this.post<PedidoVenta>(`${this.path}/${id}/confirmar`, {});
  }

  cancelar(id: number, motivo: string): Observable<PedidoVenta> {
    return this.post<PedidoVenta>(`${this.path}/${id}/cancelar`, { motivo });
  }

  cerrar(id: number, motivo: string): Observable<PedidoVenta> {
    return this.post<PedidoVenta>(`${this.path}/${id}/cerrar`, { motivo });
  }

  /** Without lines it delivers everything pending, or finishes the delivery left as a draft. */
  entregar(id: number, idempotencyKey: string, lineas?: EntregaLineaRequest[]): Observable<PedidoVenta> {
    return this.postCommand<PedidoVenta>(`${this.path}/${id}/venta`, lineas ? { lineas } : {}, idempotencyKey);
  }
}
