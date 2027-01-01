import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants';
import type {
  CuentaDisponible, CuentaFinanciera, DiferenciasExtracto, EstadoMovimiento, EstadoTransferencia, Extracto, MovimientoTesoreria,
  PaginaDinero,
  PoliticaTesoreria, SaldoCuenta, Transferencia,
} from '@core/models';
import { BaseApiService } from './base-api.service';

export type CuentaNueva = Pick<CuentaFinanciera,
  'codigo' | 'nombre' | 'tipo' | 'banco' | 'ultimosDigitos' | 'sucursalId' | 'sobregiro'>;
export type CuentaCambios = Pick<CuentaFinanciera,
  'version' | 'nombre' | 'banco' | 'ultimosDigitos' | 'sucursalId' | 'sobregiro' | 'activa'>;

@Injectable({ providedIn: 'root' })
export class TesoreriaService extends BaseApiService {
  private readonly base = API.TESORERIA;

  cuentasDisponibles(): Observable<CuentaDisponible[]> {
    return this.get(`${this.base}/cuentas-disponibles`);
  }

  cuentas(): Observable<CuentaFinanciera[]> {
    return this.get(`${this.base}/cuentas`);
  }

  saldo(id: number): Observable<SaldoCuenta> {
    return this.get(`${this.base}/cuentas/${id}/saldo`);
  }

  crearCuenta(body: CuentaNueva, key: string): Observable<CuentaFinanciera> {
    return this.postCommand(`${this.base}/cuentas`, body, key);
  }

  actualizarCuenta(id: number, body: CuentaCambios): Observable<CuentaFinanciera> {
    return this.put(`${this.base}/cuentas/${id}`, body);
  }

  politica(): Observable<PoliticaTesoreria> {
    return this.get(`${this.base}/politica`);
  }

  guardarPolitica(body: PoliticaTesoreria): Observable<PoliticaTesoreria> {
    return this.put(`${this.base}/politica`, body);
  }

  movimientos(cuentaId: number | null, estado: EstadoMovimiento | null, pagina: number, tamano: number):
    Observable<PaginaDinero<MovimientoTesoreria>> {
    return this.get(`${this.base}/movimientos`, { cuentaId: cuentaId ?? undefined, estado: estado ?? undefined, pagina, tamano });
  }

  registrarMovimiento(body: object, key: string): Observable<MovimientoTesoreria> {
    return this.postCommand(`${this.base}/movimientos`, body, key);
  }

  aprobarMovimiento(id: number, version: number): Observable<MovimientoTesoreria> {
    return this.post(`${this.base}/movimientos/${id}/aprobar`, { version });
  }

  rechazarMovimiento(id: number, version: number, motivo: string): Observable<MovimientoTesoreria> {
    return this.post(`${this.base}/movimientos/${id}/rechazar`, { version, motivo });
  }

  revertirMovimiento(id: number, version: number, motivo: string): Observable<MovimientoTesoreria> {
    return this.post(`${this.base}/movimientos/${id}/revertir`, { version, motivo });
  }

  transferencias(estado: EstadoTransferencia | null, pagina: number, tamano: number): Observable<PaginaDinero<Transferencia>> {
    return this.get(`${this.base}/transferencias`, { estado: estado ?? undefined, pagina, tamano });
  }

  registrarTransferencia(body: object, key: string): Observable<Transferencia> {
    return this.postCommand(`${this.base}/transferencias`, body, key);
  }

  aprobarTransferencia(id: number, version: number): Observable<Transferencia> {
    return this.post(`${this.base}/transferencias/${id}/aprobar`, { version });
  }

  rechazarTransferencia(id: number, version: number, motivo: string): Observable<Transferencia> {
    return this.post(`${this.base}/transferencias/${id}/rechazar`, { version, motivo });
  }

  confirmarTransferencia(id: number, version: number, fechaRecepcion: string | null): Observable<Transferencia> {
    return this.post(`${this.base}/transferencias/${id}/confirmar`, { version, fechaRecepcion });
  }

  extractos(cuentaId: number): Observable<Extracto[]> {
    return this.get(`${this.base}/extractos`, { cuentaId });
  }

  extracto(id: number): Observable<Extracto> {
    return this.get(`${this.base}/extractos/${id}`);
  }

  importarExtracto(body: { cuentaId: number; nombre: string; contenido: string; saldoInicial: number | null;
    saldoFinal: number | null }): Observable<Extracto> {
    return this.post(`${this.base}/extractos`, body);
  }

  conciliarExtracto(id: number): Observable<Extracto> {
    return this.post(`${this.base}/extractos/${id}/conciliar`, {});
  }

  diferencias(id: number): Observable<DiferenciasExtracto> {
    return this.get(`${this.base}/extractos/${id}/diferencias`);
  }

  conciliarLinea(lineaId: number, movimientoId: number): Observable<unknown> {
    return this.post(`${this.base}/lineas/${lineaId}/conciliar`, { movimientoId });
  }

  desconciliarLinea(lineaId: number): Observable<unknown> {
    return this.post(`${this.base}/lineas/${lineaId}/desconciliar`, {});
  }

  proponerAjuste(lineaId: number, concepto: string): Observable<unknown> {
    return this.post(`${this.base}/lineas/${lineaId}/proponer-ajuste`, { concepto });
  }
}
