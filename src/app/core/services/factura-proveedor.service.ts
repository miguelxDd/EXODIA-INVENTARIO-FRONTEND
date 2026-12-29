import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { ComprasPagina, DteLeido, EstadoFactura, Factura, FacturaRequest, FacturaResumen } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class FacturaProveedorService extends BaseApiService {
  listar(estado: EstadoFactura | null, pagina: number, tamano: number): Observable<ComprasPagina<FacturaResumen>> {
    return this.get<ComprasPagina<FacturaResumen>>(API.FACTURAS_PROVEEDOR, { estado: estado ?? undefined, pagina, tamano });
  }

  obtener(id: number): Observable<Factura> {
    return this.get<Factura>(`${API.FACTURAS_PROVEEDOR}/${id}`);
  }

  codigos(proveedorId: number): Observable<{ codigo: string; productoId: number }[]> {
    return this.get<{ codigo: string; productoId: number }[]>(`${API.FACTURAS_PROVEEDOR}/codigos`, { proveedorId });
  }

  leerDte(contenido: string): Observable<DteLeido> {
    return this.post<DteLeido>(`${API.FACTURAS_PROVEEDOR}/leer-dte`, { contenido });
  }

  registrar(request: FacturaRequest, idempotencyKey: string): Observable<Factura> {
    return this.postCommand<Factura>(API.FACTURAS_PROVEEDOR, request, idempotencyKey);
  }

  conciliar(id: number): Observable<Factura> {
    return this.post<Factura>(`${API.FACTURAS_PROVEEDOR}/${id}/conciliar`, {});
  }

  anular(id: number, version: number, motivo: string): Observable<Factura> {
    return this.post<Factura>(`${API.FACTURAS_PROVEEDOR}/${id}/anular`, { version, motivo });
  }
}
