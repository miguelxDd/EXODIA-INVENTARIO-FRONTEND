import type { FormaPago, TramoAntiguedad } from './finanzas.model';

export type EstadoCobrar = 'PENDIENTE' | 'PARCIAL' | 'PAGADO' | 'ANULADO';
export type EstadoCobro = 'APLICADO' | 'REVERTIDO';
export type CondicionCobrar = 'CONTADO' | 'CREDITO';

export interface FiltroCobrar {
  clienteId?: number;
  estado?: EstadoCobrar;
  conSaldo?: boolean;
  vencidos?: boolean;
  texto?: string;
}

export interface DocumentoCobrarResumen {
  id: number;
  referencia: string;
  tipo: string;
  numeroDocumento: string;
  clienteId: number;
  clienteCodigo: string;
  clienteNombre: string;
  sucursalNombre?: string | null;
  fechaEmision: string;
  vencimiento: string;
  condicion: CondicionCobrar;
  total: number;
  saldo: number;
  estado: EstadoCobrar;
  diasVencido: number;
}

export interface Aplicado {
  aplicacionId?: number;
  id: number;
  tipo?: string;
  numero?: string;
  documentoId?: number;
  referencia?: string;
  numeroDocumento?: string;
  importe: number;
  aplicadaEn: string;
  revertida: boolean;
}

export interface DocumentoCobrar extends Omit<DocumentoCobrarResumen, 'diasVencido'> {
  codigoGeneracion?: string | null;
  ventaNumero?: string | null;
  diasCredito: number;
  moneda: string;
  iva: number;
  percepcion: number;
  retencionIva: number;
  aplicado: number;
  motivoAnulacion?: string | null;
  version: number;
  cuotas: { numero: number; vencimiento: string; importe: number }[];
  aplicaciones: Aplicado[];
}

export interface Cartera {
  corte: string;
  total: SaldoCartera;
  clientes: { clienteId: number; codigo: string; nombre: string; limite: number; proximoVencimiento?: string | null; saldo: SaldoCartera }[];
}

export interface SaldoCartera {
  documentos: number;
  saldo: number;
  vencido: number;
  tramos: Record<TramoAntiguedad, number>;
}

export interface CreditoCliente {
  clienteId: number;
  limite: number;
  diasCredito: number;
  bloqueado: boolean;
  bloqueoMotivo?: string | null;
  porCobrar: number;
  comprometido: number;
  saldoAFavor: number;
  exposicion: number;
  disponible: number;
  vencido: number;
  permitido: boolean;
  causas: { codigo: string; mensaje: string }[];
  version?: number | null;
}

export interface PoliticaCredito {
  diasGraciaMora: number;
  bloquearPorMora: boolean;
  permitirAutorizar: boolean;
  separarFacturaYCobro: boolean;
}

export interface Autorizacion {
  id: number;
  referencia: string;
  importeMaximo: number;
  motivo: string;
  autorizadoPor: number;
  autorizadoEn: string;
  vigente: boolean;
  revocadaPor?: number | null;
  revocadaEn?: string | null;
  motivoRevocacion?: string | null;
}

export interface EstadoCuentaCliente {
  clienteId: number;
  codigo: string;
  nombre: string;
  saldo: number;
  movimientos: { fecha: string; tipo: string; id: number; numero: string; cargo?: number | null; abono?: number | null; saldo: number }[];
}

export interface CobroResumen {
  id: number;
  numero: string;
  fecha: string;
  clienteId: number;
  clienteCodigo: string;
  clienteNombre: string;
  formaPago: FormaPago;
  referenciaBancaria?: string | null;
  importe: number;
  disponible: number;
  estado: EstadoCobro;
}

export interface Cobro extends CobroResumen {
  notaAprobacion?: string | null;
  sucursalId?: number | null;
  cuentaFinancieraId?: number | null;
  cuentaFinancieraNombre?: string | null;
  puntoVentaId?: number | null;
  documentoOrigen?: string | null;
  comentario?: string | null;
  aplicado: number;
  reintegrado: number;
  motivoReverso?: string | null;
  revertidoPor?: number | null;
  creadoPor?: number | null;
  version: number;
  aplicaciones: Aplicado[];
}

export interface NotaCliente {
  id: number;
  referencia: string;
  numeroDocumento: string;
  clienteId: number;
  clienteCodigo: string;
  clienteNombre: string;
  fecha: string;
  importe: number;
  aplicado: number;
  reintegrado: number;
  disponible: number;
  anulada: boolean;
}

export interface AplicacionImporte {
  documentoId: number;
  importe: number;
}

export interface CobroRequest {
  clienteId: number;
  fecha: string;
  formaPago: FormaPago;
  referenciaBancaria: string | null;
  cuentaFinancieraId: number | null;
  puntoVentaId: number | null;
  comentario: string | null;
  importe: number | null;
  aplicaciones: AplicacionImporte[];
}

export interface ReintegroRequest {
  importe: number;
  formaPago: FormaPago;
  cuentaFinancieraId: number | null;
  puntoVentaId: number | null;
  motivo: string;
}
