import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  ExistenciaProducto, FiscalVenta, CalculoCorreccion, CorreccionFiscalRequest, LineaCorreccionRequest, TipoDocumentoVenta, IncidenciaResumen, CalculoVenta, CalculoVentaRequest, InventarioVenta, LoteDisponible, PrecioVenta, PrecioVentaAlta, PrecioVentaCambio, PreparacionLinea, PreparacionLineaFiltros, PrintFormat,
  Venta, DevolucionVenta, DevolucionPorRecibir, InvalidacionVentaRequest, VentaRequest, VentaResumen, VentasFiltros, VentasPagina, PersonaAnulacion,
} from '@core/models';
import { BaseApiService } from './base-api.service';
import { DteService } from './dte.service';

export type AccionVenta = 'confirmar' | 'reabrir' | 'despachar' | 'facturar' | 'anular';

@Injectable({ providedIn: 'root' })
export class VentaService extends BaseApiService {
  private readonly dte = inject(DteService);

  listar(filtros: VentasFiltros = {}): Observable<VentasPagina<VentaResumen>> {
    return this.get<VentasPagina<VentaResumen>>(API.VENTAS, {
      estado: filtros.estado ?? undefined,
      reservaEstado: filtros.reservaEstado ?? undefined,
      clienteId: filtros.clienteId ?? undefined,
      sucursalId: filtros.sucursalId ?? undefined,
      puntoVentaId: filtros.puntoVentaId ?? undefined,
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

  fiscal(id: number): Observable<FiscalVenta> {
    return this.get<FiscalVenta>(`${API.VENTAS}/${id}/fiscal`);
  }

  incidencias(resueltas: boolean, pagina = 0, tamano = 20): Observable<VentasPagina<IncidenciaResumen>> {
    return this.get<VentasPagina<IncidenciaResumen>>(`${API.VENTAS}/incidencias-fiscales`, { resueltas, pagina, tamano });
  }

  reemitir(id: number): Observable<Venta> {
    return this.postCommand<Venta>(`${API.VENTAS}/${id}/reemitir`, {}, crypto.randomUUID());
  }

  calcularCorreccion(id: number, tipoDocumento: TipoDocumentoVenta, lineas?: LineaCorreccionRequest[]): Observable<CalculoCorreccion> {
    return this.post<CalculoCorreccion>(`${API.VENTAS}/${id}/correccion-fiscal/calculo`, { tipoDocumento, lineas });
  }

  corregir(id: number, request: CorreccionFiscalRequest): Observable<Venta> {
    return this.postCommand<Venta>(`${API.VENTAS}/${id}/correccion-fiscal`, request, crypto.randomUUID());
  }

  continuarCorreccion(id: number): Observable<Venta> {
    return this.postCommand<Venta>(`${API.VENTAS}/${id}/correccion-fiscal/continuar`, {}, crypto.randomUUID());
  }

  invalidarDocumento(id: number, body: InvalidacionVentaRequest): Observable<Venta> {
    return this.postCommand<Venta>(`${API.VENTAS}/${id}/invalidar-documento`, body, crypto.randomUUID());
  }

  devolucionesPorRecibir(): Observable<DevolucionPorRecibir[]> {
    return this.get<DevolucionPorRecibir[]>(`${API.VENTAS}/devoluciones-por-recibir`);
  }

  devoluciones(id: number): Observable<DevolucionVenta[]> {
    return this.get<DevolucionVenta[]>(`${API.VENTAS}/${id}/devoluciones`);
  }

  pedirDevolucion(id: number, motivo: string, lineas: { lineaId: number; cantidad: number }[], idempotencyKey: string): Observable<DevolucionVenta> {
    return this.postCommand<DevolucionVenta>(`${API.VENTAS}/${id}/devoluciones`, { motivo, lineas }, idempotencyKey);
  }

  resolverDevolucion(id: number, devolucionId: number, accion: 'aprobar' | 'rechazar' | 'anular'): Observable<DevolucionVenta> {
    return this.postCommand<DevolucionVenta>(`${API.VENTAS}/${id}/devoluciones/${devolucionId}/${accion}`, {}, crypto.randomUUID());
  }

  ajustarDocumento(
    id: number, devolucionId: number, personas?: { responsable: PersonaAnulacion; solicitante: PersonaAnulacion },
  ): Observable<DevolucionVenta> {
    return this.post<DevolucionVenta>(`${API.VENTAS}/${id}/devoluciones/${devolucionId}/resolver`, personas ?? {});
  }

  cerrarSinDocumento(id: number, motivo: string): Observable<Venta> {
    return this.postCommand<Venta>(`${API.VENTAS}/${id}/cerrar-sin-dte`, { motivo }, crypto.randomUUID());
  }

  lotes(productoId: number, bodegaId: number): Observable<LoteDisponible[]> {
    return this.get<LoteDisponible[]>(`${API.VENTAS}/lotes`, { productoId, bodegaId });
  }

  existencias(bodegaId: number, productIds: readonly number[]): Observable<ExistenciaProducto[]> {
    return this.get<ExistenciaProducto[]>(`${API.VENTAS}/existencias`, { bodegaId, productoId: [...productIds] });
  }

  inventario(id: number): Observable<InventarioVenta> {
    return this.get<InventarioVenta>(`${API.VENTAS}/${id}/inventario`);
  }

  preparacion(filtros: PreparacionLineaFiltros): Observable<PreparacionLinea> {
    return this.get<PreparacionLinea>(`${API.VENTAS}/preparacion-linea`, {
      productoId: filtros.productoId,
      unidadId: filtros.unidadId ?? undefined,
      presentacionId: filtros.presentacionId ?? undefined,
      clienteId: filtros.clienteId ?? undefined,
      bodegaId: filtros.bodegaId ?? undefined,
      tipoDocumento: filtros.tipoDocumento,
      fecha: filtros.fecha ?? undefined,
      canal: filtros.canal ?? undefined,
      puntoVentaId: filtros.puntoVentaId ?? undefined,
      cantidad: filtros.cantidad || undefined,
    });
  }

  precios(pagina = 0, tamano = 20, productoId?: number | null, listaId?: number | null): Observable<VentasPagina<PrecioVenta>> {
    return this.get<VentasPagina<PrecioVenta>>(`${API.VENTAS}/precios`, {
      productoId: productoId ?? undefined, listaId: listaId ?? undefined, pagina, tamano,
    });
  }

  crearPrecio(precio: PrecioVentaAlta, idempotencyKey: string): Observable<PrecioVenta> {
    return this.postCommand<PrecioVenta>(`${API.VENTAS}/precios`, precio, idempotencyKey);
  }

  actualizarPrecio(id: number, version: number, precio: PrecioVentaCambio): Observable<PrecioVenta> {
    return this.put<PrecioVenta>(`${API.VENTAS}/precios/${id}`, precio, { version });
  }

  eliminarPrecio(id: number, version: number): Observable<void> {
    return this.delete(`${API.VENTAS}/precios/${id}?version=${version}`);
  }

  calcular(request: CalculoVentaRequest): Observable<CalculoVenta> {
    return this.post<CalculoVenta>(`${API.VENTAS}/calculo`, request);
  }

  respaldar(id: number): Observable<Venta> {
    return this.postCommand<Venta>(`${API.VENTAS}/${id}/respaldo`, {}, crypto.randomUUID());
  }

  // Without a format the point of sale settings decide.
  vistaPrevia(id: number, formato?: PrintFormat): Observable<Blob> {
    return this.http.post(this.url(`${API.VENTAS}/${id}/vista-previa`), null, {
      params: formato ? { formato } : {},
      responseType: 'blob',
    });
  }

  pdf(codigoGeneracion: string): Observable<Blob> {
    return this.dte.pdf(codigoGeneracion);
  }
}
