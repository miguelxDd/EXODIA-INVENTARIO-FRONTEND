import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  ComprasPagina, Devolucion, DevolucionPorDespachar, DevolucionRequest, DevolucionResumen, Devolvible, EstadoDevolucion,
  NotaCreditoRequest,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class DevolucionProveedorService extends BaseApiService {
  listar(estado: EstadoDevolucion | null, pagina: number, tamano: number): Observable<ComprasPagina<DevolucionResumen>> {
    return this.get<ComprasPagina<DevolucionResumen>>(API.DEVOLUCIONES_PROVEEDOR, { estado: estado ?? undefined, pagina, tamano });
  }

  obtener(id: number): Observable<Devolucion> {
    return this.get<Devolucion>(`${API.DEVOLUCIONES_PROVEEDOR}/${id}`);
  }

  devolvibles(ordenId: number): Observable<Devolvible[]> {
    return this.get<Devolvible[]>(`${API.DEVOLUCIONES_PROVEEDOR}/devolvibles`, { ordenId });
  }

  crear(request: DevolucionRequest, idempotencyKey: string): Observable<Devolucion> {
    return this.postCommand<Devolucion>(API.DEVOLUCIONES_PROVEEDOR, request, idempotencyKey);
  }

  aprobar(id: number, version: number): Observable<Devolucion> {
    return this.post<Devolucion>(`${API.DEVOLUCIONES_PROVEEDOR}/${id}/aprobar`, { version });
  }

  anular(id: number, version: number, motivo: string): Observable<Devolucion> {
    return this.post<Devolucion>(`${API.DEVOLUCIONES_PROVEEDOR}/${id}/anular`, { version, motivo });
  }

  cerrarSinCredito(id: number, version: number, motivo: string): Observable<Devolucion> {
    return this.post<Devolucion>(`${API.DEVOLUCIONES_PROVEEDOR}/${id}/cerrar-sin-credito`, { version, motivo });
  }

  registrarNota(id: number, request: NotaCreditoRequest, idempotencyKey: string): Observable<Devolucion> {
    return this.postCommand<Devolucion>(`${API.DEVOLUCIONES_PROVEEDOR}/${id}/nota-credito`, request, idempotencyKey);
  }

  anularNota(id: number, version: number, motivo: string): Observable<Devolucion> {
    return this.post<Devolucion>(`${API.DEVOLUCIONES_PROVEEDOR}/${id}/nota-credito/anular`, { version, motivo });
  }

  // Bodega las despacha contra Inventario, que es quien avisa a Compras.
  porDespachar(): Observable<DevolucionPorDespachar[]> {
    return this.get<DevolucionPorDespachar[]>(API.DESPACHO_DEVOLUCIONES);
  }

  paraDespachar(id: number): Observable<DevolucionPorDespachar> {
    return this.get<DevolucionPorDespachar>(`${API.DESPACHO_DEVOLUCIONES}/${id}`);
  }

  despachar(id: number, lineas: { contenedorId: number; cantidad: number }[], idempotencyKey: string):
    Observable<{ costo: number }> {
    return this.postCommand<{ costo: number }>(`${API.DESPACHO_DEVOLUCIONES}/${id}/despacho`, { lineas }, idempotencyKey);
  }
}
