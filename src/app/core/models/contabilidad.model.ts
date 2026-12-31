import type { CatalogoPagina } from './catalogo.model';

export type ContaPagina<T> = CatalogoPagina<T>;

export type ClaseCuenta = 'ACTIVO' | 'PASIVO' | 'PATRIMONIO' | 'INGRESO' | 'COSTO' | 'GASTO' | 'ORDEN';
export type NaturalezaCuenta = 'DEUDORA' | 'ACREEDORA';
export type Sentido = 'DEBE' | 'HABER';
export type Auxiliar = 'CXC' | 'CXP' | 'TESORERIA' | 'INVENTARIO' | 'ACTIVOS';
export type EstadoPartida = 'BORRADOR' | 'PENDIENTE_APROBACION' | 'APROBADA' | 'CONTABILIZADA' | 'RECHAZADA' | 'CANCELADA';
export type TipoPartida = 'DIARIO' | 'INGRESO' | 'EGRESO' | 'AJUSTE' | 'APERTURA' | 'AUTOMATICA' | 'REVERSION';
export type OrigenPartida = 'MANUAL' | 'EVENTO';
export type EstadoPeriodo = 'ABIERTO' | 'PRECIERRE' | 'CERRADO';
export type EstadoVersionRegla = 'BORRADOR' | 'PUBLICADA' | 'RETIRADA';
export type EstadoHecho = 'RECIBIDA' | 'CONTABILIZADA' | 'BLOQUEADA' | 'DESCARTADA';
export type MotivoBloqueo =
  | 'SIN_REGLA' | 'REGLA_AMBIGUA' | 'SIN_LIBRO' | 'SIN_PERIODO' | 'PERIODO_CERRADO' | 'CUENTA_INVALIDA' | 'DATOS_INCOMPLETOS'
  | 'DESCUADRADO' | 'DIMENSION_REQUERIDA' | 'ORIGEN_PENDIENTE' | 'ORIGEN_YA_REVERSADO' | 'ANTERIOR_A_APERTURA';
export type TipoDimension = 'CENTRO_COSTO' | 'PROYECTO';

export interface CuentaContable {
  id: number;
  codigo: string;
  nombre: string;
  padreId: number | null;
  clase: ClaseCuenta;
  naturaleza: NaturalezaCuenta;
  imputable: boolean;
  cuentaControl: string | null;
  requiereTercero: boolean;
  requiereCentroCosto: boolean;
  requiereProyecto: boolean;
  requiereSucursal: boolean;
  activa: boolean;
  version: number;
}

export interface CuentaContableRequest {
  codigo: string;
  nombre: string;
  padreId: number | null;
  clase: ClaseCuenta;
  naturaleza: NaturalezaCuenta | null;
  imputable: boolean;
  cuentaControl: string | null;
  requiereTercero: boolean;
  requiereCentroCosto: boolean;
  requiereProyecto: boolean;
  requiereSucursal: boolean;
}

export type CuentaContableCambio = Pick<CuentaContable,
  'version' | 'nombre' | 'cuentaControl' | 'requiereTercero' | 'requiereCentroCosto' | 'requiereProyecto' | 'requiereSucursal' | 'activa'>;

export interface Libro {
  id: number;
  codigo: string;
  nombre: string;
  moneda: string;
  principal: boolean;
}

export interface Ejercicio {
  id: number;
  libroId: number;
  nombre: string;
  inicio: string;
  fin: string;
}

export interface Periodo {
  id: number;
  libroId: number;
  ejercicioId: number;
  numero: number;
  inicio: string;
  fin: string;
  estado: EstadoPeriodo;
  revision: number;
  version: number;
}

export interface Dimension {
  id: number;
  tipo: TipoDimension;
  codigo: string;
  nombre: string;
  activo: boolean;
  version: number;
}

export interface PartidaLinea {
  cuentaId: number;
  sentido: Sentido;
  importe: number;
  sucursalId: number | null;
  centroCostoId: number | null;
  proyectoId: number | null;
  terceroTipo: 'CLIENTE' | 'PROVEEDOR' | 'OTRO' | null;
  terceroId: number | null;
  terceroNombre: string | null;
  glosa: string | null;
}

export interface PartidaLineaDetalle extends PartidaLinea {
  linea: number;
  cuentaCodigo: string;
  cuentaNombre: string;
}

export interface PartidaResumen {
  id: number;
  libroId: number;
  periodoId: number | null;
  fechaContable: string;
  tipo: TipoPartida;
  origen: OrigenPartida;
  estado: EstadoPartida;
  numero: string | null;
  concepto: string;
  referencia: string | null;
  totalDebe: number;
  totalHaber: number;
  reversaDe: number | null;
  version: number;
}

export interface MovimientoHistorial {
  accion: string;
  usuarioId: number | null;
  motivo: string | null;
  en: string;
}

export interface HechoOrigen {
  id: number;
  tipoEvento: string;
  origen: string;
  hechoId: string;
  documentoTipo: string | null;
  documentoId: number | null;
  documentoNumero: string | null;
}

export interface Partida {
  cabecera: PartidaResumen;
  motivo: string | null;
  creadoPor: number | null;
  aprobadoPor: number | null;
  contabilizadoPor: number | null;
  contabilizadoEn: string | null;
  reglaVersionId: number | null;
  revertidaPor: number | null;
  lineas: PartidaLineaDetalle[];
  hecho: HechoOrigen | null;
  historial: MovimientoHistorial[];
}

export interface PartidaRequest {
  libroId: number;
  fechaContable: string;
  tipo: TipoPartida;
  concepto: string;
  referencia: string | null;
  lineas: PartidaLinea[];
  version?: number;
}

export interface FiltroPartidas {
  libroId?: number;
  periodoId?: number;
  estado?: EstadoPartida;
  desde?: string;
  hasta?: string;
  cuentaId?: number;
  origen?: string;
  documento?: string;
}

export interface FilaBalanza {
  cuentaId: number;
  codigo: string;
  nombre: string;
  imputable: boolean;
  naturaleza: NaturalezaCuenta;
  saldoInicial: number;
  debe: number;
  haber: number;
  saldoFinal: number;
}

export interface Balanza {
  libroId: number;
  desde: string;
  hasta: string;
  cuentas: FilaBalanza[];
  totalDebe: number;
  totalHaber: number;
  totalSaldoDeudor: number;
  totalSaldoAcreedor: number;
}

export interface MovimientoMayor {
  partidaId: number;
  numero: string;
  fechaContable: string;
  concepto: string;
  referencia: string | null;
  debe: number;
  haber: number;
  saldo: number;
}

export interface Mayor {
  cuenta: CuentaContable;
  desde: string;
  hasta: string;
  saldoInicial: number;
  saldoFinal: number;
  movimientos: ContaPagina<MovimientoMayor>;
}

export interface LineaEstado {
  cuentaId: number;
  codigo: string;
  nombre: string;
  nivel: number;
  imputable: boolean;
  importe: number;
  comparativo: number | null;
  variacion: number | null;
}

export interface EstadoFinanciero {
  libroId: number;
  desde: string | null;
  hasta: string;
  comparativoDesde: string | null;
  comparativoHasta: string | null;
  preliminar: boolean;
  secciones: { clase: ClaseCuenta; total: number; totalComparativo: number | null; lineas: LineaEstado[] }[];
  resultado: number;
  resultadoComparativo: number | null;
  cuadra: boolean | null;
}

export interface CheckpointCierre {
  id: number;
  auxiliar: Auxiliar;
  origen: string;
  saldoAuxiliar: number;
  saldoMayor: number;
  diferencia: number;
  justificacion: string | null;
  vigente: boolean;
  tomadoPor: number | null;
  tomadoEn: string;
}

export interface ValidacionCierre {
  periodoId: number;
  puedeCerrar: boolean;
  puntos: { codigo: string; severidad: string; cumple: boolean; detalle: string }[];
  checkpoints: CheckpointCierre[];
}

export interface FotoCierre {
  id: number;
  revision: number;
  huella: string;
  cerradoPor: number | null;
  cerradoEn: string;
  motivo: string | null;
  reabiertoPor: number | null;
  reabiertoEn: string | null;
  motivoReapertura: string | null;
  foto: string;
}

export interface LineaRegla {
  sentido: Sentido;
  cuenta: string | null;
  mapeo: { atributo: string; cuentas: Record<string, string> } | null;
  importe: string;
  opcional: boolean;
}

export interface DefinicionRegla {
  condiciones: Record<string, string> | null;
  concepto: string | null;
  lineas: LineaRegla[];
}

export interface VersionRegla {
  numero: number;
  estado: EstadoVersionRegla;
  vigenteDesde: string;
  vigenteHasta: string | null;
  prioridad: number;
  definicion: DefinicionRegla;
  creadoPor: number | null;
  publicadoPor: number | null;
  publicadoEn: string | null;
}

export interface ReglaContable {
  id: number;
  codigo: string;
  nombre: string;
  tipoEvento: string;
  versiones: VersionRegla[];
}

export interface VersionReglaRequest {
  vigenteDesde: string;
  vigenteHasta: string | null;
  prioridad: number;
  definicion: DefinicionRegla;
}

export interface SimulacionReglaRequest {
  tipoEvento: string;
  fechaContable: string;
  importes: Record<string, number>;
  atributos: Record<string, string>;
  reglaId?: number;
  numero?: number;
}

export interface SimulacionRegla {
  asienta: boolean;
  regla: string | null;
  motivo: MotivoBloqueo | null;
  diagnostico: string | null;
  lineas: { sentido: Sentido; cuentaCodigo: string; cuentaNombre: string; importe: number }[];
}

export interface HechoContable {
  id: number;
  tipoEvento: string;
  origen: string;
  hechoId: string;
  tipoEfecto: string;
  revisionEconomica: number;
  fechaContable: string;
  documentoTipo: string | null;
  documentoId: number | null;
  documentoNumero: string | null;
  estado: EstadoHecho;
  motivoCodigo: MotivoBloqueo | null;
  diagnostico: string | null;
  partidaId: number | null;
  responsableId: number | null;
  intentos: number;
  conflictos: number;
  recibidoEn: string;
  procesadoEn: string | null;
  datos: string | null;
  datosEnConflicto: string | null;
}

export interface Apertura {
  id: number;
  libroId: number;
  auxiliar: Auxiliar;
  fechaCorte: string;
  origen: string;
  saldoAuxiliar: number;
  saldoMayor: number;
  diferencia: number;
  justificacion: string;
  partidaId: number | null;
  estadoPartida: EstadoPartida | null;
  partidaVersion: number | null;
  vigente: boolean;
}

export interface AperturaRequest {
  libroId: number;
  auxiliar: Auxiliar;
  fechaCorte: string;
  contrapartida: string;
  cuentas: { cuenta: string; importe: number; terceroNombre: string | null }[] | null;
  saldoDeclarado: number | null;
  justificacion: string;
}
