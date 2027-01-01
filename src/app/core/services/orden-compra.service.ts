import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  Aprobador, CalculoOrden, ComprasPagina, NivelAprobacion, OrdenPorAprobar, OrdenCompra, OrdenCompraRequest, OrdenCompraResumen, OrdenesCompraFiltros,
  RecepcionOrden, HistorialOrden, PoliticaCompras, PoliticaComprasRequest, PerfilCompras, VersionPoliticaCompras, EvaluacionPolitica, RecepcionDetalle, FiltrosRecepcion, AnticipoOrden,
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

  anticipos(id: number): Observable<AnticipoOrden[]> {
    return this.get<AnticipoOrden[]>(`${API.ORDENES_COMPRA}/${id}/anticipos`);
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

  aprobar(id: number, version: number): Observable<OrdenCompra> {
    return this.post<OrdenCompra>(`${API.ORDENES_COMPRA}/${id}/aprobar`, { version });
  }

  enviar(id: number, version: number): Observable<OrdenCompra> {
    return this.post<OrdenCompra>(`${API.ORDENES_COMPRA}/${id}/enviar`, { version });
  }

  rechazar(id: number, motivo: string): Observable<OrdenCompra> {
    return this.post<OrdenCompra>(`${API.ORDENES_COMPRA}/${id}/rechazar`, { motivo });
  }

  porAprobar(): Observable<OrdenPorAprobar[]> {
    return this.get<OrdenPorAprobar[]>(`${API.ORDENES_COMPRA}/por-aprobar`);
  }

  niveles(): Observable<NivelAprobacion[]> {
    return this.get<NivelAprobacion[]>(`${API.POLITICA_COMPRAS}/niveles`);
  }

  guardarNiveles(niveles: NivelAprobacion[]): Observable<NivelAprobacion[]> {
    return this.put<NivelAprobacion[]>(`${API.POLITICA_COMPRAS}/niveles`, { niveles });
  }

  aprobadores(): Observable<Aprobador[]> {
    return this.get<Aprobador[]>(`${API.POLITICA_COMPRAS}/aprobadores`);
  }

  cancelar(id: number, motivo: string): Observable<OrdenCompra> {
    return this.post<OrdenCompra>(`${API.ORDENES_COMPRA}/${id}/cancelar`, { motivo });
  }

  historial(id: number): Observable<HistorialOrden[]> {
    return this.get<HistorialOrden[]>(`${API.ORDENES_COMPRA}/${id}/historial`);
  }

  politica(): Observable<PoliticaCompras> {
    return this.get<PoliticaCompras>(API.POLITICA_COMPRAS);
  }

  guardarPolitica(request: PoliticaComprasRequest): Observable<PoliticaCompras> {
    return this.put<PoliticaCompras>(API.POLITICA_COMPRAS, request);
  }

  aplicarPerfil(perfil: PerfilCompras, version: number): Observable<PoliticaCompras> {
    return this.post<PoliticaCompras>(`${API.POLITICA_COMPRAS}/aplicar-perfil`, { perfil, version });
  }

  historialPolitica(): Observable<VersionPoliticaCompras[]> {
    return this.get<VersionPoliticaCompras[]>(`${API.POLITICA_COMPRAS}/historial`);
  }

  evaluacion(ordenId: number): Observable<EvaluacionPolitica> {
    return this.get<EvaluacionPolitica>(`${API.POLITICA_COMPRAS}/evaluacion`, { ordenId });
  }

  cerrar(id: number, version: number, motivo: string): Observable<OrdenCompra> {
    return this.post<OrdenCompra>(`${API.ORDENES_COMPRA}/${id}/cerrar?version=${version}`, { motivo });
  }

  recepcionesDeOrden(id: number): Observable<RecepcionDetalle[]> {
    return this.get<RecepcionDetalle[]>(`${API.ORDENES_COMPRA}/${id}/recepciones`);
  }

  recepciones(filtros: FiltrosRecepcion, pagina: number, tamano: number): Observable<ComprasPagina<RecepcionDetalle>> {
    return this.get<ComprasPagina<RecepcionDetalle>>(`${API.ORDENES_COMPRA}/recepciones`, {
      proveedorId: filtros.proveedorId ?? undefined,
      bodegaId: filtros.bodegaId ?? undefined,
      estado: filtros.estado ?? undefined,
      desde: filtros.desde ?? undefined,
      hasta: filtros.hasta ?? undefined,
      otraBodega: filtros.otraBodega || undefined,
      pendienteRegularizacion: filtros.pendienteRegularizacion || undefined,
      pagina,
      tamano,
    });
  }

  pendientes(id: number): Observable<RecepcionOrden[]> {
    return this.get<RecepcionOrden[]>(`${API.ORDENES_COMPRA}/${id}/recepciones-pendientes`);
  }

  reintentar(id: number): Observable<RecepcionOrden[]> {
    return this.post<RecepcionOrden[]>(`${API.ORDENES_COMPRA}/${id}/recepciones-pendientes/reintentar`, {});
  }
}
