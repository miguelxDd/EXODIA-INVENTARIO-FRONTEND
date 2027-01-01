export type TipoCuentaFinanciera = 'BANCO' | 'CAJA_GENERAL' | 'ADQUIRENTE';

export interface CuentaFinanciera {
  id: number;
  codigo: string;
  nombre: string;
  tipo: TipoCuentaFinanciera;
  banco?: string | null;
  ultimosDigitos?: string | null;
  moneda: string;
  sucursalId?: number | null;
  sobregiro: number;
  saldo: number;
  activa: boolean;
  version: number;
}

/** An account that can be picked in a shift or a collection; it carries no balance. */
export type CuentaDisponible = Pick<CuentaFinanciera, 'id' | 'codigo' | 'nombre' | 'tipo'>;

export interface SaldoCuenta {
  cuentaId: number;
  moneda: string;
  saldo: number;
  salidasPendientes: number;
  disponible: number;
  enTransitoPorRecibir: number;
}

export interface PoliticaTesoreria {
  montoAprobacion: number;
  cerradoHasta?: string | null;
}

export type EstadoMovimiento = 'PENDIENTE_APROBACION' | 'CONFIRMADO' | 'RECHAZADO' | 'REVERTIDO';
export type TipoMovimientoManual = 'SALDO_INICIAL' | 'INGRESO' | 'INTERES' | 'EGRESO' | 'COMISION';

export interface MovimientoTesoreria {
  notaAprobacion?: string | null;
  id: number;
  numero: string;
  cuentaId: number;
  sentido: 'ENTRADA' | 'SALIDA';
  tipo: string;
  importe: number;
  fecha: string;
  concepto: string;
  referenciaBancaria?: string | null;
  tercero?: string | null;
  estado: EstadoMovimiento;
  registradoPor: number;
  aprobadoPor?: number | null;
  motivoRechazo?: string | null;
  saldoPosterior?: number | null;
  version: number;
}

export type EstadoTransferencia = 'PENDIENTE_APROBACION' | 'EN_TRANSITO' | 'LIQUIDADA' | 'RECHAZADA';

export interface Transferencia {
  notaAprobacion?: string | null;
  id: number;
  numero: string;
  tipo: 'TRANSFERENCIA' | 'DEPOSITO';
  cuentaOrigenId: number;
  cuentaDestinoId: number;
  importe: number;
  fecha: string;
  fechaRecepcion?: string | null;
  concepto: string;
  referencia?: string | null;
  estado: EstadoTransferencia;
  registradaPor: number;
  motivoRechazo?: string | null;
  version: number;
}

export interface LineaExtracto {
  id: number;
  fila: number;
  fecha: string;
  referencia?: string | null;
  descripcion: string;
  importe: number;
  coincidencia?: 'AUTOMATICA' | 'MANUAL' | 'AJUSTE' | null;
  movimientoId?: number | null;
  propuestaId?: number | null;
}

export interface Extracto {
  id: number;
  cuentaId: number;
  nombre: string;
  saldoInicial?: number | null;
  saldoFinal?: number | null;
  lineasOmitidas: number;
  importadoEn: string;
  lineas: LineaExtracto[];
}

export interface DiferenciasExtracto {
  noRegistradasEnLibros: { linea: LineaExtracto; sentidoPropuesto: string; importePropuesto: number }[];
  noReflejadasEnBanco: MovimientoTesoreria[];
}
