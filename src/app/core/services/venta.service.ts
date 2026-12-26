import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { Venta, VentaRequest, VentaResumen, VentasFiltros, VentasPagina } from '@core/models';
import { BaseApiService } from './base-api.service';
import { DteService } from './dte.service';

export type AccionVenta = 'confirmar' | 'despachar' | 'facturar' | 'anular';

@Injectable({ providedIn: 'root' })
export class VentaService extends BaseApiService {
  private readonly dte = inject(DteService);

  listar(filtros: VentasFiltros = {}): Observable<VentasPagina<VentaResumen>> {
    return this.get<VentasPagina<VentaResumen>>(API.VENTAS, {
      estado: filtros.estado ?? undefined,
      clienteId: filtros.clienteId ?? undefined,
      desde: filtros.desde ?? undefined,
      hasta: filtros.hasta ?? undefined,
      q: filtros.q?.trim() || undefined,
      pagina: filtros.pagina ?? 0,
      tamano: filtros.tamano ?? 20,
    });
  }

  obtener(id: number): Observable<Venta> {
    return this.get<Venta>(`${API.VENTAS}/${id}`);
  }

  crear(request: VentaRequest, idempotencyKey: string): Observable<Venta> {
    return this.postCommand<Venta>(API.VENTAS, request, idempotencyKey);
  }

  actualizar(id: number, version: number, request: VentaRequest): Observable<Venta> {
    return this.put<Venta>(`${API.VENTAS}/${id}`, request, { version });
  }

  ejecutar(id: number, accion: AccionVenta, idempotencyKey: string): Observable<Venta> {
    return this.postCommand<Venta>(`${API.VENTAS}/${id}/${accion}`, {}, idempotencyKey);
  }

  pdf(codigoGeneracion: string): Observable<Blob> {
    return this.dte.pdf(codigoGeneracion);
  }
}
