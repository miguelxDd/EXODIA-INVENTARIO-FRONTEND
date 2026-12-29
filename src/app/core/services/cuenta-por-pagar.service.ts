import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import { Cuenta, ComprasPagina, CuentaResumen, EstadoCuentaProveedor, FiltroCuentas, NotaCreditoSaldo, Pago, PagoRequest, PagoResumen, PoliticaPago, SaldosPorProveedor } from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class CuentaPorPagarService extends BaseApiService {
  listar(filtro: FiltroCuentas, pagina: number, tamano: number): Observable<ComprasPagina<CuentaResumen>> {
    return this.get<ComprasPagina<CuentaResumen>>(API.CUENTAS_POR_PAGAR, { ...filtro, pagina, tamano });
  }

  saldos(): Observable<SaldosPorProveedor> {
    return this.get<SaldosPorProveedor>(`${API.CUENTAS_POR_PAGAR}/proveedores`);
  }

  obtener(id: number): Observable<Cuenta> {
    return this.get<Cuenta>(`${API.CUENTAS_POR_PAGAR}/${id}`);
  }

  retener(id: number, version: number, motivo: string): Observable<Cuenta> {
    return this.post<Cuenta>(`${API.CUENTAS_POR_PAGAR}/${id}/retener`, { version, motivo });
  }

  liberar(id: number, version: number): Observable<Cuenta> {
    return this.post<Cuenta>(`${API.CUENTAS_POR_PAGAR}/${id}/liberar`, { version });
  }

  estadoCuenta(proveedorId: number): Observable<EstadoCuentaProveedor> {
    return this.get<EstadoCuentaProveedor>(`${API.CUENTAS_POR_PAGAR}/proveedores/${proveedorId}/estado-cuenta`);
  }

  pagos(pagina: number, tamano: number): Observable<ComprasPagina<PagoResumen>> {
    return this.get<ComprasPagina<PagoResumen>>(API.PAGOS_PROVEEDOR, { pagina, tamano });
  }

  pago(id: number): Observable<Pago> {
    return this.get<Pago>(`${API.PAGOS_PROVEEDOR}/${id}`);
  }

  pagar(request: PagoRequest, idempotencyKey: string): Observable<Pago> {
    return this.postCommand<Pago>(API.PAGOS_PROVEEDOR, request, idempotencyKey);
  }

  revertir(id: number, version: number, motivo: string): Observable<Pago> {
    return this.post<Pago>(`${API.PAGOS_PROVEEDOR}/${id}/revertir`, { version, motivo });
  }

  notasConSaldo(proveedorId: number): Observable<ComprasPagina<NotaCreditoSaldo>> {
    return this.get<ComprasPagina<NotaCreditoSaldo>>(API.NOTAS_CREDITO_PROVEEDOR, { proveedorId, conSaldo: true, tamano: 100 });
  }

  aplicarNota(id: number, documentoId: number, importe: number, idempotencyKey: string): Observable<unknown> {
    return this.postCommand<unknown>(`${API.NOTAS_CREDITO_PROVEEDOR}/${id}/aplicar`, { documentoId, importe }, idempotencyKey);
  }

  revertirNota(id: number, aplicacionId: number): Observable<unknown> {
    return this.post<unknown>(`${API.NOTAS_CREDITO_PROVEEDOR}/${id}/aplicaciones/${aplicacionId}/revertir`, {});
  }

  politica(): Observable<PoliticaPago> {
    return this.get<PoliticaPago>(`${API.CUENTAS_POR_PAGAR}/politica`);
  }

  guardarPolitica(separarRegistroYPago: boolean): Observable<PoliticaPago> {
    return this.put<PoliticaPago>(`${API.CUENTAS_POR_PAGAR}/politica`, { separarRegistroYPago });
  }
}
