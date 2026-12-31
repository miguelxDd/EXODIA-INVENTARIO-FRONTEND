import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  AprobacionVenta, CategoriaOpcion, ConciliacionCajaVentas, ConciliacionVentas, LiquidacionComision, MargenVenta, ReglaComision,
  ReglaComisionRequest, VendedorVenta, Venta,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class VentaGestionService extends BaseApiService {
  margen(saleId: number): Observable<MargenVenta> {
    return this.get<MargenVenta>(`${API.VENTAS}/${saleId}/margen`);
  }

  aprobarMargen(saleId: number): Observable<MargenVenta> {
    return this.post<MargenVenta>(`${API.VENTAS}/${saleId}/aprobar-margen`, {});
  }

  aprobarMargenPedido(orderId: number): Observable<void> {
    return this.post<void>(`${API.VENTAS}/pedidos/${orderId}/aprobar-margen`, {});
  }

  aprobaciones(): Observable<AprobacionVenta[]> {
    return this.get<AprobacionVenta[]>(`${API.VENTAS}/aprobaciones`);
  }

  aprobarDevolucion(saleId: number, returnId: number): Observable<unknown> {
    return this.post(`${API.VENTAS}/${saleId}/devoluciones/${returnId}/aprobar`, {});
  }

  rechazarDevolucion(saleId: number, returnId: number): Observable<unknown> {
    return this.post(`${API.VENTAS}/${saleId}/devoluciones/${returnId}/rechazar`, {});
  }

  vendedores(): Observable<VendedorVenta[]> {
    return this.get<VendedorVenta[]>(`${API.VENTAS}/vendedores`);
  }

  asignarVendedor(saleId: number, vendedorId: number): Observable<Venta> {
    return this.put<Venta>(`${API.VENTAS}/${saleId}/vendedor`, { vendedorId });
  }

  reglas(): Observable<ReglaComision[]> {
    return this.get<ReglaComision[]>(`${API.VENTAS}/comisiones/reglas`);
  }

  crearRegla(request: ReglaComisionRequest): Observable<ReglaComision> {
    return this.post<ReglaComision>(`${API.VENTAS}/comisiones/reglas`, request);
  }

  actualizarRegla(id: number, version: number, request: ReglaComisionRequest): Observable<ReglaComision> {
    return this.put<ReglaComision>(`${API.VENTAS}/comisiones/reglas/${id}`, request, { version });
  }

  liquidaciones(): Observable<LiquidacionComision[]> {
    return this.get<LiquidacionComision[]>(`${API.VENTAS}/comisiones/liquidaciones`);
  }

  misLiquidaciones(): Observable<LiquidacionComision[]> {
    return this.get<LiquidacionComision[]>(`${API.VENTAS}/comisiones/mias`);
  }

  liquidacion(id: number): Observable<LiquidacionComision> {
    return this.get<LiquidacionComision>(`${API.VENTAS}/comisiones/liquidaciones/${id}`);
  }

  calcularLiquidacion(periodo: string): Observable<LiquidacionComision> {
    return this.post<LiquidacionComision>(`${API.VENTAS}/comisiones/liquidaciones`, { periodo });
  }

  avanzarLiquidacion(id: number, step: 'aprobar' | 'pagar'): Observable<LiquidacionComision> {
    return this.post<LiquidacionComision>(`${API.VENTAS}/comisiones/liquidaciones/${id}/${step}`, {});
  }

  categorias(): Observable<CategoriaOpcion[]> {
    return this.get<CategoriaOpcion[]>('/api/v1/categorias');
  }

  conciliacion(tipo?: string | null): Observable<ConciliacionVentas> {
    return this.get<ConciliacionVentas>(`${API.VENTAS}/conciliacion`, tipo ? { tipo } : undefined);
  }

  conciliarVenta(saleId: number): Observable<ConciliacionVentas> {
    return this.post<ConciliacionVentas>(`${API.VENTAS}/${saleId}/conciliar`, {});
  }

  conciliacionCaja(desde: string, hasta: string): Observable<ConciliacionCajaVentas> {
    return this.get<ConciliacionCajaVentas>(`${API.VENTAS}/conciliacion/caja`, { desde, hasta });
  }
}
