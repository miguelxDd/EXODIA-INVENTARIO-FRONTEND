import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import {
  ComprasPagina, EstadoSolicitud, OrdenCompra, OrdenarSolicitudRequest, SolicitudCompra, SolicitudCompraRequest,
  SolicitudCompraResumen,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class SolicitudCompraService extends BaseApiService {
  listar(estado: EstadoSolicitud | null, pagina: number, tamano: number): Observable<ComprasPagina<SolicitudCompraResumen>> {
    return this.get<ComprasPagina<SolicitudCompraResumen>>(API.SOLICITUDES_COMPRA, { estado: estado ?? undefined, pagina, tamano });
  }

  obtener(id: number): Observable<SolicitudCompra> {
    return this.get<SolicitudCompra>(`${API.SOLICITUDES_COMPRA}/${id}`);
  }

  crear(request: SolicitudCompraRequest, idempotencyKey: string): Observable<SolicitudCompra> {
    return this.postCommand<SolicitudCompra>(API.SOLICITUDES_COMPRA, request, idempotencyKey);
  }

  actualizar(id: number, version: number, request: SolicitudCompraRequest): Observable<SolicitudCompra> {
    return this.put<SolicitudCompra>(`${API.SOLICITUDES_COMPRA}/${id}`, request, { version });
  }

  enviar(id: number, version: number): Observable<SolicitudCompra> {
    return this.post<SolicitudCompra>(`${API.SOLICITUDES_COMPRA}/${id}/enviar`, { version });
  }

  aprobar(id: number, version: number): Observable<SolicitudCompra> {
    return this.post<SolicitudCompra>(`${API.SOLICITUDES_COMPRA}/${id}/aprobar`, { version });
  }

  rechazar(id: number, version: number, motivo: string): Observable<SolicitudCompra> {
    return this.post<SolicitudCompra>(`${API.SOLICITUDES_COMPRA}/${id}/rechazar`, { version, motivo });
  }

  cancelar(id: number, version: number, motivo: string): Observable<SolicitudCompra> {
    return this.post<SolicitudCompra>(`${API.SOLICITUDES_COMPRA}/${id}/cancelar`, { version, motivo });
  }

  cerrar(id: number, version: number, motivo: string): Observable<SolicitudCompra> {
    return this.post<SolicitudCompra>(`${API.SOLICITUDES_COMPRA}/${id}/cerrar`, { version, motivo });
  }

  ordenar(id: number, request: OrdenarSolicitudRequest, idempotencyKey: string): Observable<OrdenCompra> {
    return this.postCommand<OrdenCompra>(`${API.SOLICITUDES_COMPRA}/${id}/ordenes`, request, idempotencyKey);
  }
}
