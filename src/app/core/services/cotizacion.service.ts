import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  AdjudicarRequest, CompararPreciosRequest, ComprasPagina, Cotizacion, CotizacionRequest, CotizacionResumen, DesviacionPrecio,
  EstadoCotizacion, OfertaRequest, PrecioCompra,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class CotizacionService extends BaseApiService {
  listar(estado: EstadoCotizacion | null, pagina: number, tamano: number): Observable<ComprasPagina<CotizacionResumen>> {
    return this.get<ComprasPagina<CotizacionResumen>>(API.COTIZACIONES, { estado: estado ?? undefined, pagina, tamano });
  }

  obtener(id: number): Observable<Cotizacion> {
    return this.get<Cotizacion>(`${API.COTIZACIONES}/${id}`);
  }

  crear(request: CotizacionRequest, idempotencyKey: string): Observable<Cotizacion> {
    return this.postCommand<Cotizacion>(API.COTIZACIONES, request, idempotencyKey);
  }

  responder(id: number, proveedorId: number, request: OfertaRequest): Observable<Cotizacion> {
    return this.put<Cotizacion>(`${API.COTIZACIONES}/${id}/ofertas/${proveedorId}`, request);
  }

  descartar(id: number, version: number): Observable<Cotizacion> {
    return this.post<Cotizacion>(`${API.COTIZACIONES}/${id}/descartar`, { version });
  }

  adjudicar(id: number, request: AdjudicarRequest): Observable<Cotizacion> {
    return this.post<Cotizacion>(`${API.COTIZACIONES}/${id}/adjudicar`, request);
  }

  precios(productoId: number | null, proveedorId: number | null): Observable<PrecioCompra[]> {
    return this.get<PrecioCompra[]>(API.PRECIOS_COMPRA, { productoId: productoId ?? undefined, proveedorId: proveedorId ?? undefined });
  }

  comparar(request: CompararPreciosRequest): Observable<DesviacionPrecio[]> {
    return this.post<DesviacionPrecio[]>(`${API.PRECIOS_COMPRA}/comparar`, request);
  }

  desviaciones(ordenId: number): Observable<DesviacionPrecio[]> {
    return this.get<DesviacionPrecio[]>(`${API.PRECIOS_COMPRA}/desviaciones`, { ordenId });
  }

  tolerancia(): Observable<{ desviacionMaxima: number }> {
    return this.get<{ desviacionMaxima: number }>(`${API.POLITICA_COMPRAS}/precios`);
  }

  guardarTolerancia(desviacionMaxima: number): Observable<{ desviacionMaxima: number }> {
    return this.put<{ desviacionMaxima: number }>(`${API.POLITICA_COMPRAS}/precios`, { desviacionMaxima });
  }
}
