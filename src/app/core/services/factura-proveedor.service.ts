import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { ComprasPagina, DteLeido, EstadoFactura, Factura, FacturaRequest, FacturaResumen, Tolerancias, CargoTercero, VerificacionFiscalRequest, AdjuntoDocumento, EstadoDePago, FacturaAgrupadaRequest,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class FacturaProveedorService extends BaseApiService {
  listar(estado: EstadoFactura | null, porSincronizar: boolean, pagina: number, tamano: number):
    Observable<ComprasPagina<FacturaResumen>> {
    return this.get<ComprasPagina<FacturaResumen>>(API.FACTURAS_PROVEEDOR,
      { estado: estado ?? undefined, porSincronizar: porSincronizar || undefined, pagina, tamano });
  }

  aceptar(id: number, version: number, comentario: string, autorizaCantidad?: boolean): Observable<Factura> {
    return this.post<Factura>(`${API.FACTURAS_PROVEEDOR}/${id}/aceptar`, { version, comentario, autorizaCantidad });
  }

  verificarFiscal(id: number, request: VerificacionFiscalRequest): Observable<Factura> {
    return this.post<Factura>(`${API.FACTURAS_PROVEEDOR}/${id}/verificacion-fiscal`, request);
  }

  adjuntoFiscal(id: number, verificacionId: number): Observable<Blob> {
    return this.getBlob(`${API.FACTURAS_PROVEEDOR}/${id}/verificaciones-fiscales/${verificacionId}/adjunto`);
  }

  rechazar(id: number, version: number, motivo: string): Observable<Factura> {
    return this.post<Factura>(`${API.FACTURAS_PROVEEDOR}/${id}/rechazar`, { version, motivo });
  }

  reintentarEmision(id: number): Observable<Factura> {
    return this.post<Factura>(`${API.FACTURAS_PROVEEDOR}/${id}/emision-dte/reintentar`, {});
  }

  reintentarAjuste(id: number): Observable<Factura> {
    return this.post<Factura>(`${API.FACTURAS_PROVEEDOR}/${id}/ajuste-costo/reintentar`, {});
  }

  reenviarCuentaPorPagar(id: number): Observable<Factura> {
    return this.post<Factura>(`${API.FACTURAS_PROVEEDOR}/${id}/cuenta-por-pagar/reintentar`, {});
  }

  tolerancias(): Observable<Tolerancias> {
    return this.get<Tolerancias>(`${API.POLITICA_COMPRAS}/tolerancias`);
  }

  guardarTolerancias(tolerancias: Tolerancias): Observable<Tolerancias> {
    return this.put<Tolerancias>(`${API.POLITICA_COMPRAS}/tolerancias`, tolerancias);
  }

  obtener(id: number): Observable<Factura> {
    return this.get<Factura>(`${API.FACTURAS_PROVEEDOR}/${id}`);
  }

  cargosTerceros(ordenId: number): Observable<CargoTercero[]> {
    return this.get<CargoTercero[]>(`${API.FACTURAS_PROVEEDOR}/cargos-terceros`, { ordenId });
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

  registrarAgrupada(request: FacturaAgrupadaRequest, idempotencyKey: string): Observable<Factura[]> {
    return this.postCommand<Factura[]>(`${API.FACTURAS_PROVEEDOR}/agrupadas`, request, idempotencyKey);
  }

  adjuntos(id: number): Observable<AdjuntoDocumento[]> {
    return this.get<AdjuntoDocumento[]>(`${API.FACTURAS_PROVEEDOR}/${id}/adjuntos`);
  }

  adjuntar(
    id: number, adjunto: { nombre: string; tipo: string; contenido: string; original: boolean },
  ): Observable<AdjuntoDocumento[]> {
    return this.post<AdjuntoDocumento[]>(`${API.FACTURAS_PROVEEDOR}/${id}/adjuntos`, adjunto);
  }

  descargarAdjunto(id: number, adjuntoId: number): Observable<Blob> {
    return this.getBlob(`${API.FACTURAS_PROVEEDOR}/${id}/adjuntos/${adjuntoId}`);
  }

  estadoPago(id: number): Observable<EstadoDePago> {
    return this.get<EstadoDePago>(`${API.FACTURAS_PROVEEDOR}/${id}/estado-pago`);
  }
}
