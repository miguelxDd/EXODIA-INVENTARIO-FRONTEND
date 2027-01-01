import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  AdjudicarRequest, CompararPreciosRequest, ComprasPagina, Cotizacion, CotizacionRequest, CotizacionResumen, DesviacionPrecio,
  EstadoCotizacion, OfertaRequest, PrecioCompra, AdjuntoCotizacion, ExcepcionOfertas, VersionOferta,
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

  invitar(id: number, version: number, proveedores: number[], fechaCierre?: string): Observable<Cotizacion> {
    return this.post<Cotizacion>(`${API.COTIZACIONES}/${id}/invitados`, { version, proveedores, fechaCierre });
  }

  desierta(id: number, version: number, causa: string): Observable<Cotizacion> {
    return this.post<Cotizacion>(`${API.COTIZACIONES}/${id}/desierta`, { version, causa });
  }

  versiones(id: number, proveedorId: number): Observable<VersionOferta[]> {
    return this.get<VersionOferta[]>(`${API.COTIZACIONES}/${id}/ofertas/${proveedorId}/versiones`);
  }

  adjuntos(id: number): Observable<AdjuntoCotizacion[]> {
    return this.get<AdjuntoCotizacion[]>(`${API.COTIZACIONES}/${id}/adjuntos`);
  }

  adjuntar(
    id: number, adjunto: { proveedorId?: number; nombre: string; tipoContenido: string; contenido: string },
  ): Observable<AdjuntoCotizacion[]> {
    return this.post<AdjuntoCotizacion[]>(`${API.COTIZACIONES}/${id}/adjuntos`, adjunto);
  }

  descargarAdjunto(id: number, adjuntoId: number): Observable<Blob> {
    return this.getBlob(`${API.COTIZACIONES}/${id}/adjuntos/${adjuntoId}`);
  }

  excepciones(ordenId: number): Observable<ExcepcionOfertas[]> {
    return this.get<ExcepcionOfertas[]>(API.EXCEPCIONES_OFERTAS, { ordenId });
  }

  pedirExcepcion(ordenId: number, motivo: string): Observable<ExcepcionOfertas[]> {
    return this.post<ExcepcionOfertas[]>(API.EXCEPCIONES_OFERTAS, { ordenId, motivo });
  }

  resolverExcepcion(id: number, aprobar: boolean, motivo?: string): Observable<ExcepcionOfertas[]> {
    return this.post<ExcepcionOfertas[]>(`${API.EXCEPCIONES_OFERTAS}/${id}/${aprobar ? 'aprobar' : 'rechazar'}`, { motivo });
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
