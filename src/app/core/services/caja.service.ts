import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import type {
  Arqueo, EstadoTurno, FondoCajaChica, MovimientoCaja, PaginaDinero, Reposicion, Turno, Vale,
} from '@core/models';
import { BaseApiService } from './base-api.service';

@Injectable({ providedIn: 'root' })
export class CajaService extends BaseApiService {
  private readonly base = API.CAJAS;

  turnos(estado: EstadoTurno | null, pagina: number, tamano: number): Observable<PaginaDinero<Turno>> {
    return this.get(`${this.base}/turnos`, { estado: estado ?? undefined, pagina, tamano });
  }

  miTurno(): Observable<Turno> {
    return this.get(`${this.base}/turnos/mio`);
  }

  turno(id: number): Observable<Turno> {
    return this.get(`${this.base}/turnos/${id}`);
  }

  movimientos(id: number): Observable<MovimientoCaja[]> {
    return this.get(`${this.base}/turnos/${id}/movimientos`);
  }

  arqueos(id: number): Observable<Arqueo[]> {
    return this.get(`${this.base}/turnos/${id}/arqueos`);
  }

  abrir(body: { puntoVentaId: number; fondoInicial: number; cuentaCajaId: number | null }, key: string): Observable<unknown> {
    return this.postCommand(`${this.base}/turnos`, body, key);
  }

  entrada(id: number, body: object, key: string): Observable<unknown> {
    return this.postCommand(`${this.base}/turnos/${id}/entradas`, body, key);
  }

  retiro(id: number, body: object, key: string): Observable<unknown> {
    return this.postCommand(`${this.base}/turnos/${id}/retiros`, body, key);
  }

  deposito(id: number, body: object, key: string): Observable<unknown> {
    return this.postCommand(`${this.base}/turnos/${id}/depositos`, body, key);
  }

  arquear(id: number, version: number, denominaciones: { valor: number; cantidad: number }[]): Observable<unknown> {
    return this.post(`${this.base}/turnos/${id}/arqueo`, { version, denominaciones });
  }

  aprobarArqueo(id: number, version: number, motivo: string): Observable<unknown> {
    return this.post(`${this.base}/turnos/${id}/arqueo/aprobar`, { version, motivo });
  }

  rechazarArqueo(id: number, version: number): Observable<unknown> {
    return this.post(`${this.base}/turnos/${id}/arqueo/rechazar`, { version });
  }

  fondos(): Observable<FondoCajaChica[]> {
    return this.get(`${this.base}/fondos`);
  }

  fondo(id: number): Observable<FondoCajaChica> {
    return this.get(`${this.base}/fondos/${id}`);
  }

  crearFondo(body: object, key: string): Observable<unknown> {
    return this.postCommand(`${this.base}/fondos`, body, key);
  }

  actualizarFondo(id: number, body: object): Observable<unknown> {
    return this.put(`${this.base}/fondos/${id}`, body);
  }

  vales(fondoId: number): Observable<Vale[]> {
    return this.get(`${this.base}/fondos/${fondoId}/vales`);
  }

  registrarVale(fondoId: number, body: object, key: string): Observable<unknown> {
    return this.postCommand(`${this.base}/fondos/${fondoId}/vales`, body, key);
  }

  aprobarVale(id: number, version: number): Observable<unknown> {
    return this.post(`${this.base}/vales/${id}/aprobar`, { version });
  }

  rechazarVale(id: number, version: number, motivo: string): Observable<unknown> {
    return this.post(`${this.base}/vales/${id}/rechazar`, { version, motivo });
  }

  reposiciones(fondoId: number): Observable<Reposicion[]> {
    return this.get(`${this.base}/fondos/${fondoId}/reposiciones`);
  }

  reponer(fondoId: number, cuentaId: number, key: string): Observable<unknown> {
    return this.postCommand(`${this.base}/fondos/${fondoId}/reposiciones`, { cuentaId }, key);
  }

  aprobarReposicion(id: number, version: number): Observable<unknown> {
    return this.post(`${this.base}/reposiciones/${id}/aprobar`, { version });
  }

  rechazarReposicion(id: number, version: number): Observable<unknown> {
    return this.post(`${this.base}/reposiciones/${id}/rechazar`, { version });
  }
}
