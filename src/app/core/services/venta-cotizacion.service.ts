import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { CotizacionVenta, CotizacionVentaRequest, CotizacionVentaResumen, CotizacionesVentaFiltros, VentasPagina } from '@core/models';
import { BaseApiService } from './base-api.service';

export type AccionCotizacionVenta = 'enviar' | 'aceptar' | 'rechazar' | 'anular' | 'copiar' | 'convertir' | 'pedido';

@Injectable({ providedIn: 'root' })
export class CotizacionVentaService extends BaseApiService {
  private readonly path = `${API.VENTAS}/cotizaciones`;

  listar(filtros: CotizacionesVentaFiltros = {}): Observable<VentasPagina<CotizacionVentaResumen>> {
    return this.get<VentasPagina<CotizacionVentaResumen>>(this.path, {
      estado: filtros.estado ?? undefined,
      clienteId: filtros.clienteId ?? undefined,
      q: filtros.q?.trim() || undefined,
      pagina: filtros.pagina ?? 0,
      tamano: filtros.tamano ?? 20,
    });
  }

  obtener(id: number): Observable<CotizacionVenta> {
    return this.get<CotizacionVenta>(`${this.path}/${id}`);
  }

  crear(request: CotizacionVentaRequest, idempotencyKey: string): Observable<CotizacionVenta> {
    return this.postCommand<CotizacionVenta>(this.path, request, idempotencyKey);
  }

  actualizar(id: number, version: number, request: CotizacionVentaRequest): Observable<CotizacionVenta> {
    return this.put<CotizacionVenta>(`${this.path}/${id}`, request, { version });
  }

  ejecutar(id: number, accion: AccionCotizacionVenta, body: unknown, idempotencyKey: string): Observable<CotizacionVenta> {
    return this.postCommand<CotizacionVenta>(`${this.path}/${id}/${accion}`, body, idempotencyKey);
  }

  pdf(id: number): Observable<Blob> {
    return this.getBlob(`${this.path}/${id}/pdf`);
  }
}
