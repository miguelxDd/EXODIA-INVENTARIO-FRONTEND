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
  version: number;
  cuotas: { numero: number; vencimiento: string; importe: number }[];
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
