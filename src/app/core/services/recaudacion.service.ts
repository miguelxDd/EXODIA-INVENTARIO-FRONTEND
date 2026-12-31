import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import type {
  AvisoProveedor, Contracargo, CuentaProveedor, EstadoIntencion, Intencion, LiquidacionAdquirente, PaginaDinero, Reembolso,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class RecaudacionService extends BaseApiService {
  private readonly base = API.RECAUDACION;

  cuentas(): Observable<CuentaProveedor[]> {
    return this.get(`${this.base}/cuentas`);
  }

  crearCuenta(body: object, key: string): Observable<unknown> {
    return this.postCommand(`${this.base}/cuentas`, body, key);
  }

  actualizarCuenta(id: number, body: object): Observable<unknown> {
    return this.put(`${this.base}/cuentas/${id}`, body);
  }

  intenciones(estado: EstadoIntencion | null, pagina: number, tamano: number): Observable<PaginaDinero<Intencion>> {
    return this.get(`${this.base}/intenciones`, { estado: estado ?? undefined, pagina, tamano });
  }

  intencion(id: number): Observable<Intencion> {
    return this.get(`${this.base}/intenciones/${id}`);
  }

  crearIntencion(body: object, key: string): Observable<Intencion> {
    return this.postCommand(`${this.base}/intenciones`, body, key);
  }

  procesar(id: number, token: string | null, key: string): Observable<Intencion> {
    return this.postCommand(`${this.base}/intenciones/${id}/procesar`, { token }, key);
  }

  consultar(id: number): Observable<Intencion> {
    return this.post(`${this.base}/intenciones/${id}/consultar-estado`, {});
  }

  cancelar(id: number): Observable<Intencion> {
    return this.post(`${this.base}/intenciones/${id}/cancelar`, {});
  }

  reembolsos(pagina: number, tamano: number): Observable<PaginaDinero<Reembolso>> {
    return this.get(`${this.base}/reembolsos`, { pagina, tamano });
  }

  pedirReembolso(body: object, key: string): Observable<unknown> {
    return this.postCommand(`${this.base}/reembolsos`, body, key);
  }

  aprobarReembolso(id: number): Observable<unknown> {
    return this.post(`${this.base}/reembolsos/${id}/aprobar`, {});
  }

  rechazarReembolso(id: number, motivo: string): Observable<unknown> {
    return this.post(`${this.base}/reembolsos/${id}/rechazar`, { motivo });
  }

  consultarReembolso(id: number): Observable<unknown> {
    return this.post(`${this.base}/reembolsos/${id}/consultar-estado`, {});
  }

  liquidaciones(pagina: number, tamano: number): Observable<PaginaDinero<LiquidacionAdquirente>> {
    return this.get(`${this.base}/liquidaciones`, { pagina, tamano });
  }

  liquidar(cuentaProveedorId: number, key: string): Observable<unknown> {
    return this.postCommand(`${this.base}/liquidaciones`, { cuentaProveedorId }, key);
  }

  contracargos(): Observable<Contracargo[]> {
    return this.get(`${this.base}/disputas`);
  }

  evidencia(id: number, evidencia: string): Observable<unknown> {
    return this.post(`${this.base}/disputas/${id}/evidencias`, { evidencia });
  }

  avisos(): Observable<AvisoProveedor[]> {
    return this.get(`${this.base}/avisos`, { estado: 'REVISION' });
  }
}
