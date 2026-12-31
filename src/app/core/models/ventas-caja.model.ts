export interface NotaAjusteVenta {
  id: number;
  numero: string;
  tipo: '05' | '06';
  devolucionId: number | null;
  motivo: string;
  estado: 'PENDIENTE' | 'EMITIDA' | 'RECHAZADA';
  subtotal: number;
  iva: number;
  total: number;
  codigoGeneracion: string | null;
  numeroControl: string | null;
  error: string | null;
  emitidaEn: string | null;
  reintegrado: boolean;
  reintegroImporte: number | null;
  reintegroReferencia: string | null;
  lineas: { descripcion: string; cantidad: number; precioUnitario: number; descuento: number | null }[];
}

export interface CargoNotaDebito {
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
}

export type FormaCobroVenta = 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA' | 'CHEQUE';
export type EstadoCobroVenta = 'PENDIENTE' | 'REGISTRADO' | 'RECHAZADO' | 'REVERTIDO';

export interface CobroVenta {
  id: number;
  referencia: string;
  forma: FormaCobroVenta;
  importe: number;
  referenciaBancaria: string | null;
  estado: EstadoCobroVenta;
  turnoNumero: string | null;
  intencionNumero: string | null;
  devuelto: number | null;
  motivo: string | null;
  error: string | null;
  creadoEn: string;
}

export interface CobrosVenta {
  valor: number;
  cobrado: number;
  pendiente: number;
  porReintegrar: number;
  cobros: CobroVenta[];
}

export interface CobroVentaRequest {
  forma: FormaCobroVenta;
  importe: number;
  token?: string;
  referencia?: string;
}

export interface ReintegroNotaRequest {
  formaPago: FormaCobroVenta;
  puntoVentaId?: number;
  cuentaFinancieraId?: number;
  motivo: string;
}

export interface CuentaOrigenDinero {
  id: number;
  codigo: string;
  nombre: string;
  tipo: 'BANCO' | 'CAJA_GENERAL' | 'ADQUIRENTE';
  banco: string | null;
  activa: boolean;
}


export interface CreditoClienteVenta {
  limite: number;
  diasCredito: number;
  bloqueado: boolean;
  bloqueoMotivo: string | null;
  exposicion: number;
  disponible: number;
  vencido: number;
  permitido: boolean;
  causas: { codigo: string; mensaje: string }[];
}
