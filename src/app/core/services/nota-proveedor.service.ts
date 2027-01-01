import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API } from '@core/constants';
import { NotaProveedor, NotaProveedorRequest } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class NotaProveedorService extends BaseApiService {
  deFactura(facturaId: number): Observable<NotaProveedor[]> {
    return this.get<NotaProveedor[]>(`${API.FACTURAS_PROVEEDOR}/${facturaId}/notas`);
  }

  delPeriodo(desde: string, hasta: string): Observable<NotaProveedor[]> {
    return this.get<NotaProveedor[]>(API.NOTAS_PROVEEDOR, { desde, hasta });
  }

  registrar(facturaId: number, request: NotaProveedorRequest, idempotencyKey: string): Observable<NotaProveedor> {
    return this.postCommand<NotaProveedor>(`${API.FACTURAS_PROVEEDOR}/${facturaId}/notas`, request, idempotencyKey);
  }

  aprobar(id: number, version: number): Observable<NotaProveedor> {
    return this.http.post<{ datos: NotaProveedor }>(this.url(`${API.NOTAS_PROVEEDOR}/${id}/aprobar`), null, { params: { version } })
      .pipe(map(r => r.datos));
  }

  anular(id: number, version: number, motivo: string): Observable<NotaProveedor> {
    return this.post<NotaProveedor>(`${API.NOTAS_PROVEEDOR}/${id}/anular`, { version, motivo });
  }
}
