import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import type {
  AplicacionImporte, Autorizacion, Cartera, Cobro, CobroRequest, CobroResumen, CreditoCliente, DocumentoCobrar, DocumentoCobrarResumen,
  EstadoCuentaCliente, FiltroCobrar, NotaCliente, PaginaDinero, PoliticaCredito, ReintegroRequest,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class CuentaPorCobrarService extends BaseApiService {
  listar(filtro: FiltroCobrar, pagina: number, tamano: number): Observable<PaginaDinero<DocumentoCobrarResumen>> {
    return this.get(API.CUENTAS_POR_COBRAR, { ...filtro, pagina, tamano });
  }

  documento(id: number): Observable<DocumentoCobrar> {
    return this.get(`${API.CUENTAS_POR_COBRAR}/${id}`);
  }

  cartera(): Observable<Cartera> {
    return this.get(`${API.CUENTAS_POR_COBRAR}/clientes`);
  }

  estadoCuenta(clienteId: number): Observable<EstadoCuentaCliente> {
    return this.get(`${API.CUENTAS_POR_COBRAR}/clientes/${clienteId}/estado-cuenta`);
  }

  credito(clienteId: number): Observable<CreditoCliente> {
    return this.get(`${API.CUENTAS_POR_COBRAR}/clientes/${clienteId}/credito`);
  }

  guardarCredito(clienteId: number, body: { limite: number; dias: number; bloqueoMotivo: string | null; version: number | null }):
    Observable<CreditoCliente> {
    return this.put(`${API.CUENTAS_POR_COBRAR}/clientes/${clienteId}/credito`, body);
  }

  autorizar(body: { clienteId: number; referencia: string; importeMaximo: number; motivo: string;
    cliente: { id: number; codigo: string; nombre: string } }): Observable<Autorizacion> {
    return this.post(`${API.CUENTAS_POR_COBRAR}/autorizaciones`, body);
  }

  autorizaciones(clienteId: number): Observable<Autorizacion[]> {
    return this.get(`${API.CUENTAS_POR_COBRAR}/autorizaciones`, { clienteId });
  }

  revocarAutorizacion(id: number, motivo: string): Observable<Autorizacion> {
    return this.post(`${API.CUENTAS_POR_COBRAR}/autorizaciones/${id}/revocar`, { motivo });
  }

  politica(): Observable<PoliticaCredito> {
    return this.get(`${API.CUENTAS_POR_COBRAR}/politica`);
  }

  guardarPolitica(politica: PoliticaCredito): Observable<PoliticaCredito> {
    return this.put(`${API.CUENTAS_POR_COBRAR}/politica`, politica);
  }

  cobros(clienteId: number | null, pagina: number, tamano: number): Observable<PaginaDinero<CobroResumen>> {
    return this.get(API.COBROS, { clienteId: clienteId ?? undefined, pagina, tamano });
  }

  cobro(id: number): Observable<Cobro> {
    return this.get(`${API.COBROS}/${id}`);
  }

  cobrar(request: CobroRequest, key: string): Observable<Cobro> {
    return this.postCommand(API.COBROS, request, key);
  }

  aplicarCobro(id: number, aplicaciones: AplicacionImporte[], key: string): Observable<Cobro> {
    return this.postCommand(`${API.COBROS}/${id}/aplicaciones`, { aplicaciones }, key);
  }

  revertirAplicacion(id: number, aplicacionId: number): Observable<Cobro> {
    return this.post(`${API.COBROS}/${id}/aplicaciones/${aplicacionId}/revertir`, {});
  }

  revertirCobro(id: number, version: number, motivo: string): Observable<Cobro> {
    return this.post(`${API.COBROS}/${id}/revertir`, { version, motivo });
  }

  reintegrarCobro(id: number, request: ReintegroRequest, key: string): Observable<Cobro> {
    return this.postCommand(`${API.COBROS}/${id}/reintegros`, request, key);
  }

  notas(clienteId: number | null, pagina: number, tamano: number): Observable<PaginaDinero<NotaCliente>> {
    return this.get(API.NOTAS_CREDITO_CLIENTE, { clienteId: clienteId ?? undefined, pagina, tamano });
  }

  aplicarNota(id: number, aplicaciones: AplicacionImporte[], key: string): Observable<NotaCliente> {
    return this.postCommand(`${API.NOTAS_CREDITO_CLIENTE}/${id}/aplicaciones`, { aplicaciones }, key);
  }

  reintegrarNota(id: number, request: ReintegroRequest, key: string): Observable<NotaCliente> {
    return this.postCommand(`${API.NOTAS_CREDITO_CLIENTE}/${id}/reintegros`, request, key);
  }
}
