export type EstadoTurno = 'ABIERTO' | 'EN_APROBACION' | 'CERRADO';
export type MedioCaja = 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA' | 'CHEQUE';
export type TipoEntradaCaja = 'VENTA_CONTADO' | 'COBRO' | 'INGRESO';
export type EstadoVale = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';

export type EstadoReposicion = 'PENDIENTE' | 'APROBADA' | 'RECHAZADA';

export interface Turno {
  notaAprobacion?: string | null;
  id: number;
  numero: string;
  puntoVentaId: number;
  puntoVentaCodigo: string;
  puntoVentaNombre: string;
  sucursalId: number;
  cajeroId: number;
  estado: EstadoTurno;
  fondoInicial: number;
  abiertoEn: string;
  cerradoEn?: string | null;
  contado?: number | null;
  esperado?: number | null;
  diferencia?: number | null;
  motivoDiferencia?: string | null;
  version: number;
}

export interface MovimientoCaja {
  id: number;
  tipo: string;
  medio: MedioCaja;
  sentido: 'ENTRADA' | 'SALIDA';
  importe: number;
  concepto: string;
  documento?: string | null;
  creadoEn: string;
}

export interface Arqueo {
  id: number;
  contado: number;
  esperado: number;
  diferencia: number;
  contadoPor: number;
  creadoEn: string;
}

export interface FondoCajaChica {
  id: number;
  codigo: string;
  nombre: string;
  sucursalId?: number | null;
  montoFijo: number;
  limiteVale: number;
  saldo: number;
  activo: boolean;
  version: number;
}

export interface Vale {
  notaAprobacion?: string | null;
  id: number;
  numero: string;
  importe: number;
  concepto: string;
  beneficiario: string;
  comprobante?: string | null;
  estado: EstadoVale;
  reposicionId?: number | null;
  registradoPor: number;
  motivoRechazo?: string | null;
  version: number;
}

export interface Reposicion {
  notaAprobacion?: string | null;
  id: number;
  numero: string;
  cuentaId: number;
  importe: number;
  estado: EstadoReposicion;
  registradaPor: number;
  version: number;
}
