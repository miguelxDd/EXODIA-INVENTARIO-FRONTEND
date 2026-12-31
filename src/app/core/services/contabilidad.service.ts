import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/constants/api.constants';
import {
  Apertura, AperturaRequest, Balanza, ContaPagina, CuentaContable, CuentaContableCambio, CuentaContableRequest, Dimension,
  Ejercicio, EstadoFinanciero, EstadoHecho, FiltroPartidas, FotoCierre, HechoContable, Libro, Mayor, MotivoBloqueo,
  MovimientoHistorial, Partida, PartidaRequest, PartidaResumen, Periodo, ReglaContable, SimulacionRegla, SimulacionReglaRequest,
  TipoDimension, ValidacionCierre, VersionReglaRequest, Auxiliar,
} from '@core/models';
import { BaseApiService } from './base-api.service';

export type PasoPartida = 'solicitar-aprobacion' | 'aprobar' | 'contabilizar';
export type PasoPartidaConMotivo = 'rechazar' | 'cancelar';
export type PasoPeriodo = 'precierre' | 'cerrar' | 'reabrir';

@Injectable({ providedIn: 'root' })
export class ContabilidadService extends BaseApiService {
  private readonly root = API.CONTABILIDAD;
  private readonly dimensionPath = { CENTRO_COSTO: 'centros-costo', PROYECTO: 'proyectos' } as const;

  cuentas(): Observable<CuentaContable[]> {
    return this.get(`${this.root}/cuentas`);
  }

  crearCuenta(data: CuentaContableRequest): Observable<CuentaContable> {
    return this.post(`${this.root}/cuentas`, data);
  }

  actualizarCuenta(id: number, data: CuentaContableCambio): Observable<CuentaContable> {
    return this.patch(`${this.root}/cuentas/${id}`, data);
  }

  sembrar(vigenteDesde: string): Observable<{ cuentasCreadas: number; reglasCreadas: number }> {
    return this.post(`${this.root}/planes-cuentas/semilla`, { semilla: 'sv-base', vigenteDesde });
  }

  libros(): Observable<Libro[]> {
    return this.get(`${this.root}/libros`);
  }

  crearLibro(codigo: string, nombre: string): Observable<Libro> {
    return this.post(`${this.root}/libros`, { codigo, nombre });
  }

  ejercicios(libroId: number): Observable<Ejercicio[]> {
    return this.get(`${this.root}/ejercicios`, { libroId });
  }

  crearEjercicio(data: { libroId: number; nombre: string; inicio: string; fin: string; periodosMensuales: boolean }): Observable<Ejercicio> {
    return this.post(`${this.root}/ejercicios`, data);
  }

  periodos(libroId: number): Observable<Periodo[]> {
    return this.get(`${this.root}/periodos`, { libroId });
  }

  crearPeriodo(data: { ejercicioId: number; numero: number; inicio: string; fin: string }): Observable<Periodo> {
    return this.post(`${this.root}/periodos`, data);
  }

  dimensiones(tipo: TipoDimension): Observable<Dimension[]> {
    return this.get(`${this.root}/${this.dimensionPath[tipo]}`);
  }

  crearDimension(tipo: TipoDimension, codigo: string, nombre: string): Observable<Dimension> {
    return this.post(`${this.root}/${this.dimensionPath[tipo]}`, { codigo, nombre });
  }

  actualizarDimension(id: number, data: { version: number; nombre: string; activo: boolean }): Observable<Dimension> {
    return this.patch(`${this.root}/dimensiones/${id}`, data);
  }

  partidas(filtro: FiltroPartidas, pagina: number, tamano: number): Observable<ContaPagina<PartidaResumen>> {
    return this.get(`${this.root}/partidas`, { ...filtro, pagina, tamano });
  }

  partida(id: number): Observable<Partida> {
    return this.get(`${this.root}/partidas/${id}`);
  }

  crearPartida(data: PartidaRequest, key: string): Observable<Partida> {
    return this.postCommand(`${this.root}/partidas`, data, key);
  }

  actualizarPartida(id: number, data: PartidaRequest): Observable<Partida> {
    return this.put(`${this.root}/partidas/${id}`, data);
  }

  avanzarPartida(id: number, paso: PasoPartida, version: number): Observable<Partida> {
    return this.post(`${this.root}/partidas/${id}/${paso}`, { version });
  }

  detenerPartida(id: number, paso: PasoPartidaConMotivo, version: number, motivo: string): Observable<Partida> {
    return this.post(`${this.root}/partidas/${id}/${paso}`, { version, motivo });
  }

  revertirPartida(id: number, fechaContable: string, motivo: string, key: string): Observable<Partida> {
    return this.postCommand(`${this.root}/partidas/${id}/revertir`, { fechaContable, motivo }, key);
  }

  balanza(libroId: number, hasta: string, desde?: string): Observable<Balanza> {
    return this.get(`${this.root}/consultas/balanza`, { libroId, hasta, desde: desde || undefined });
  }

  mayor(libroId: number, cuentaId: number, hasta: string, desde: string | undefined, pagina: number, tamano: number): Observable<Mayor> {
    return this.get(`${this.root}/consultas/mayor`, { libroId, cuentaId, hasta, desde: desde || undefined, pagina, tamano });
  }

  diario(libroId: number, desde: string, hasta: string, pagina: number, tamano: number): Observable<ContaPagina<Partida>> {
    return this.get(`${this.root}/consultas/diario`, { libroId, desde, hasta, pagina, tamano });
  }

  balanceGeneral(libroId: number, hasta: string, comparativo?: string): Observable<EstadoFinanciero> {
    return this.get(`${this.root}/estados-financieros/balance-general`, { libroId, hasta, comparativo: comparativo || undefined });
  }

  resultados(libroId: number, desde: string, hasta: string, comparativoDesde?: string, comparativoHasta?: string): Observable<EstadoFinanciero> {
    return this.get(`${this.root}/estados-financieros/resultados`, {
      libroId, desde, hasta,
      comparativoDesde: comparativoDesde || undefined, comparativoHasta: comparativoHasta || undefined,
    });
  }

  validarCierre(periodoId: number): Observable<ValidacionCierre> {
    return this.get(`${this.root}/periodos/${periodoId}/validar-cierre`);
  }

  checkpoint(periodoId: number, auxiliar: Auxiliar, saldoDeclarado: number | null, justificacion: string | null): Observable<ValidacionCierre> {
    return this.post(`${this.root}/periodos/${periodoId}/checkpoints`, { auxiliar, saldoDeclarado, justificacion });
  }

  pasoPeriodo(periodoId: number, paso: PasoPeriodo, version: number, motivo: string | null): Observable<Periodo> {
    return this.post(`${this.root}/periodos/${periodoId}/${paso}`, { version, motivo });
  }

  historialPeriodo(periodoId: number): Observable<MovimientoHistorial[]> {
    return this.get(`${this.root}/periodos/${periodoId}/historial`);
  }

  cierres(periodoId: number): Observable<FotoCierre[]> {
    return this.get(`${this.root}/periodos/${periodoId}/cierres`);
  }

  reglas(): Observable<ReglaContable[]> {
    return this.get(`${this.root}/reglas`);
  }

  crearRegla(data: { codigo: string; nombre: string; tipoEvento: string; version: VersionReglaRequest }): Observable<ReglaContable> {
    return this.post(`${this.root}/reglas`, data);
  }

  crearVersion(reglaId: number, data: VersionReglaRequest): Observable<ReglaContable> {
    return this.post(`${this.root}/reglas/${reglaId}/versiones`, data);
  }

  cambiarVersion(reglaId: number, numero: number, paso: 'publicar' | 'retirar'): Observable<ReglaContable> {
    return this.post(`${this.root}/reglas/${reglaId}/versiones/${numero}/${paso}`, {});
  }

  simular(data: SimulacionReglaRequest): Observable<SimulacionRegla> {
    return this.post(`${this.root}/reglas/simular`, data);
  }

  hechos(filtro: { estado?: EstadoHecho; motivo?: MotivoBloqueo; tipoEvento?: string; conflicto?: boolean }, pagina: number,
         tamano: number): Observable<ContaPagina<HechoContable>> {
    return this.get(`${this.root}/intenciones-posting`, { ...filtro, pagina, tamano });
  }

  reprocesarHecho(id: number, fechaContable: string | null): Observable<HechoContable> {
    return this.post(`${this.root}/intenciones-posting/${id}/reprocesar`, { fechaContable });
  }

  reprocesarTodos(): Observable<{ procesados: number; contabilizados: number; bloqueados: number }> {
    return this.post(`${this.root}/intenciones-posting/reprocesar`, {});
  }

  asignarHecho(id: number, usuarioId: number): Observable<HechoContable> {
    return this.post(`${this.root}/intenciones-posting/${id}/asignar`, { usuarioId });
  }

  descartarHecho(id: number, motivo: string): Observable<HechoContable> {
    return this.post(`${this.root}/intenciones-posting/${id}/descartar`, { motivo });
  }

  aperturas(): Observable<Apertura[]> {
    return this.get(`${this.root}/aperturas`);
  }

  crearApertura(data: AperturaRequest, key: string): Observable<Apertura> {
    return this.postCommand(`${this.root}/aperturas`, data, key);
  }
}
