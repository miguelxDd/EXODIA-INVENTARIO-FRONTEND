import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API } from '@core/constants';
import {
  AbrirDisputaRequest, CerrarDisputaRequest, ComprasPagina, DevolucionResumen, Disputa, DisputaFiltros, FacturaResumen,
  ResolverDisputaRequest, SeguimientoDisputaRequest,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class DisputaService extends BaseApiService {
  private readonly root = API.DISPUTAS;

  listar(filtros: DisputaFiltros = {}): Observable<Disputa[]> {
    return this.get(this.root, {
      estado: filtros.estado ?? undefined, proveedorId: filtros.proveedorId ?? undefined, ordenId: filtros.ordenId ?? undefined,
    });
  }

  obtener(id: number): Observable<Disputa> {
    return this.get(`${this.root}/${id}`);
  }

  abrir(request: AbrirDisputaRequest, idempotencyKey: string): Observable<Disputa> {
    return this.postCommand(this.root, request, idempotencyKey);
  }

  seguir(id: number, request: SeguimientoDisputaRequest, idempotencyKey: string): Observable<Disputa> {
    return this.postCommand(`${this.root}/${id}/seguimientos`, request, idempotencyKey);
  }

  resolver(id: number, request: ResolverDisputaRequest): Observable<Disputa> {
    return this.post(`${this.root}/${id}/resolucion`, request);
  }

  cerrar(id: number, request: CerrarDisputaRequest): Observable<Disputa> {
    return this.post(`${this.root}/${id}/cierre`, request);
  }

  evidencia(id: number, seguimientoId: number): Observable<Blob> {
    return this.getBlob(`${this.root}/${id}/seguimientos/${seguimientoId}/evidencia`);
  }

  facturasDeOrden(ordenId: number): Observable<FacturaResumen[]> {
    return this.get<ComprasPagina<FacturaResumen>>(API.FACTURAS_PROVEEDOR, { ordenId, tamano: 100 })
      .pipe(map(page => page.contenido));
  }

  devolucionesDeOrden(ordenId: number): Observable<DevolucionResumen[]> {
    return this.get<ComprasPagina<DevolucionResumen>>(API.DEVOLUCIONES_PROVEEDOR, { ordenId, tamano: 100 })
      .pipe(map(page => page.contenido));
  }
}
