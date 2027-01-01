export type EstadoCuenta = 'BLOQUEADO' | 'PENDIENTE' | 'PARCIAL' | 'PAGADO' | 'ANULADO';
export type TramoAntiguedad = 'POR_VENCER' | 'DE_1_A_30' | 'DE_31_A_60' | 'DE_61_A_90' | 'MAS_DE_90';

export interface CuentaResumen {
  id: number;
  referencia: string;
  proveedorId: number;
  proveedorCodigo: string;
  proveedorNombre: string;
  tipo: string;
  numeroDocumento: string;
  fechaEmision: string;
  vencimiento: string;
  diasVencido: number;
  total: number;
  saldo: number;
  estado: EstadoCuenta;
  bloqueo?: string | null;
}

export interface Cuenta extends Omit<CuentaResumen, 'bloqueo'> {
  origen: 'COMPRAS';
  origenId?: number | null;
  codigoGeneracion?: string | null;
  ordenNumero?: string | null;
  sucursalNombre?: string | null;
  diasCredito: number;
  moneda: string;
  percepcion: number;
  retencionIva: number;
  retencionRenta: number;
  aplicado: number;
  bloqueoOrigen?: string | null;
  retenidoMotivo?: string | null;
  retenidoPor?: number | null;
  motivoAnulacion?: string | null;
  retenido?: number;
  reservado?: number;
  notas?: { aplicacionId: number; notaId: number; referencia: string; numeroDocumento: string; importe: number;
    automatica: boolean; revertida: boolean }[];
  version: number;
  cuotas: { numero: number; vencimiento: string; importe: number }[];
  pagos: { pagoId: number; numero: string; fecha: string; importe: number; estado: EstadoPago }[];
}

export interface SaldoCuentas {
  documentos: number;
  saldo: number;
  bloqueado: number;
  vencido: number;
  tramos: Record<TramoAntiguedad, number>;
}

export interface SaldosPorProveedor {
  fecha: string;
  totales: SaldoCuentas;
  proveedores: { proveedorId: number; codigo: string; nombre: string; proximoVencimiento: string; saldo: SaldoCuentas }[];
}

export interface FiltroCuentas {
  estado?: EstadoCuenta;
  proveedorId?: number;
  conSaldo?: boolean;
  vencidos?: boolean;
  texto?: string;
}

export type FormaPago = 'TRANSFERENCIA' | 'CHEQUE' | 'EFECTIVO' | 'TARJETA' | 'OTRO';
export type EstadoPago = 'APLICADO' | 'REVERTIDO';

export interface PagoResumen {
  id: number;
  numero: string;
  fecha: string;
  proveedorId: number;
  proveedorCodigo: string;
  proveedorNombre: string;
  formaPago: FormaPago;
  referenciaBancaria?: string | null;
  importe: number;
  disponible?: number;
  estado: EstadoPago;
  creadoPor?: number | null;
}

export interface Pago extends PagoResumen {
  notaAprobacion?: string | null;
  comentario?: string | null;
  motivoReverso?: string | null;
  revertidoPor?: number | null;
  version: number;
  aplicado?: number;
  cuentaFinancieraId?: number | null;
  aplicaciones: { id?: number; documentoId: number; referencia: string; numeroDocumento: string; importe: number; revertida?: boolean }[];
}

export interface PagoRequest {
  fecha: string;
  formaPago: FormaPago;
  referenciaBancaria: string | null;
  comentario: string | null;
  aplicaciones: { documentoId: number; importe: number }[];
  proveedorId?: number;
  importe?: number;
  cuentaFinancieraId?: number | null;
  /** Purchase order an advance is paid against. */
  ordenNumero?: string;
}

export interface EstadoCuentaProveedor {
  proveedorId: number;
  proveedorCodigo: string;
  proveedorNombre: string;
  saldo: number;
  movimientos: {
    fecha: string;
    tipo: 'DOCUMENTO' | 'PAGO' | 'NOTA_CREDITO';
    id: number;
    numero: string;
    cargo?: number | null;
    abono?: number | null;
    saldo: number;
  }[];
}

export interface PoliticaPago {
  separarRegistroYPago: boolean;
  montoAprobacion?: number | null;
}

export interface NotaCreditoSaldo {
  id: number;
  referencia: string;
  proveedorId: number;
  numeroDocumento: string;
  fechaEmision: string;
  total: number;
  saldo: number;
}

export type EstadoLote = 'PENDIENTE' | 'APROBADO' | 'PAGADO' | 'CANCELADO';

export interface LotePago {
  notaAprobacion?: string | null;
  id: number;
  numero: string;
  descripcion: string;
  fechaPrevista: string;
  total: number;
  estado: EstadoLote;
  creadoPor?: number | null;
  aprobadoPor?: number | null;
  motivoCancelacion?: string | null;
  version: number;
  detalle: { documentoId: number; referencia: string; proveedorNombre: string; importe: number; pagoId?: number | null }[];
}
