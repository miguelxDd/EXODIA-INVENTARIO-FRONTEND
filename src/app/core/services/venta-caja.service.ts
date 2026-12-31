import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API } from '@core/constants';
import {
  CargoNotaDebito, CobroVentaRequest, CobrosVenta, CreditoClienteVenta, CuentaOrigenDinero, NotaAjusteVenta, ReintegroNotaRequest,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class VentaCajaService extends BaseApiService {
  private path(saleId: number): string { return `${API.VENTAS}/${saleId}`; }

  cobros(saleId: number): Observable<CobrosVenta> {
    return this.get<CobrosVenta>(`${this.path(saleId)}/cobros`);
  }

  cobrar(saleId: number, request: CobroVentaRequest, idempotencyKey: string): Observable<CobrosVenta> {
    return this.postCommand<CobrosVenta>(`${this.path(saleId)}/cobros`, request, idempotencyKey);
  }

  reintegrarCobro(saleId: number, cobroId: number, motivo: string): Observable<CobrosVenta> {
    return this.postCommand<CobrosVenta>(`${this.path(saleId)}/cobros/${cobroId}/reintegro`, { motivo }, crypto.randomUUID());
  }

  notas(saleId: number): Observable<NotaAjusteVenta[]> {
    return this.get<NotaAjusteVenta[]>(`${this.path(saleId)}/notas`);
  }

  cargar(saleId: number, motivo: string, lineas: CargoNotaDebito[], idempotencyKey: string): Observable<NotaAjusteVenta> {
    return this.postCommand<NotaAjusteVenta>(`${this.path(saleId)}/notas-debito`, { motivo, lineas }, idempotencyKey);
  }

  reintegrarNota(saleId: number, noteId: number, request: ReintegroNotaRequest): Observable<CobrosVenta> {
    return this.post<CobrosVenta>(`${this.path(saleId)}/notas/${noteId}/reintegro`, request);
  }

  credito(clienteId: number): Observable<CreditoClienteVenta> {
    return this.get<CreditoClienteVenta>(`/api/v1/cuentas-por-cobrar/clientes/${clienteId}/credito`);
  }

  cuentasOrigen(): Observable<CuentaOrigenDinero[]> {
    return this.get<CuentaOrigenDinero[]>(`/api/v1/tesoreria/cuentas`)
      .pipe(map(list => list.filter(account => account.activa && account.tipo !== 'ADQUIRENTE')));
  }
}
