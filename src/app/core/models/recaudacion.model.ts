export type EstadoIntencion = 'CREADA' | 'PENDIENTE' | 'DESCONOCIDA' | 'RECHAZADA' | 'CANCELADA' | 'CAPTURADA' | 'LIQUIDADA';
export type EstadoReembolso = 'PENDIENTE_APROBACION' | 'PROCESANDO' | 'DESCONOCIDO' | 'CONFIRMADO' | 'RECHAZADO';
export type MedioRecaudo = 'TARJETA' | 'TRANSFERENCIA';

export interface CuentaProveedor {
  id: number;
  codigo: string;
  nombre: string;
  proveedor: string;
  identificador: string;
  cuentaAdquirenteId: number;
  cuentaBancoId: number;
  cuentaAdquirenteNombre?: string | null;
  cuentaBancoNombre?: string | null;
  activa: boolean;
}

export interface OperacionRecaudo {
  id: number;
  intencionId: number;
  tipo: 'CAPTURA' | 'REEMBOLSO' | 'CONTRACARGO' | 'REVERSO_CONTRACARGO';
  importe: number;
  fecha: string;
  liquidacionId?: number | null;
  tesoreria: 'PENDIENTE' | 'REGISTRADA';
  errorTesoreria?: string | null;
}

export interface Intencion {
  id: number;
  numero: string;
  origen: 'VENTAS' | 'CXC' | 'MANUAL';
  referencia: string;
  medio: MedioRecaudo;
  importe: number;
  estado: EstadoIntencion;
  cliente?: string | null;
  descripcion?: string | null;
  capturado: number;
  reembolsado: number;
  contracargado: number;
  aplicacionCxc: 'NO_APLICA' | 'PENDIENTE' | 'APLICADA';
  intentos: { numero: number; estado: string; referenciaExterna?: string | null; motivo?: string | null }[];
  operaciones: OperacionRecaudo[];
}

export interface Reembolso {
  notaAprobacion?: string | null;
  id: number;
  numero: string;
  intencionId: number;
  importe: number;
  motivo: string;
  estado: EstadoReembolso;
  solicitadoPor: number;
  motivoRechazo?: string | null;
}

export interface LiquidacionAdquirente {
  id: number;
  numero: string;
  cuentaProveedorId: number;
  fecha: string;
  bruto: number;
  comision: number;
  neto: number;
  tesoreria: 'PENDIENTE' | 'REGISTRADA';
  errorTesoreria?: string | null;
  operaciones: OperacionRecaudo[];
}

export interface Contracargo {
  id: number;
  intencionId: number;
  externaId: string;
  importe: number;
  motivo: string;
  estado: 'ABIERTA' | 'GANADA' | 'PERDIDA';
  evidencia?: string | null;
}

export interface AvisoProveedor {
  id: number;
  eventoExterno: string;
  tipo: string;
  claveExterna: string;
  estado: string;
  nota?: string | null;
}
