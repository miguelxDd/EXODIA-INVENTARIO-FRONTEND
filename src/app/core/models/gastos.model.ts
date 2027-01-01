import type { FormaPago } from './finanzas.model';

export type EstadoAnticipo = 'SOLICITADO' | 'APROBADO' | 'ENTREGADO' | 'LIQUIDADO' | 'RECHAZADO' | 'ANULADO';
export type EstadoRendicion = 'ENVIADA' | 'APROBADA' | 'LIQUIDADA' | 'RECHAZADA' | 'ANULADA';
export type TipoComprobante = 'DTE_COMPRA' | 'SUJETO_EXCLUIDO';
export type ConceptoGasto = 'ALIMENTACION' | 'HOSPEDAJE' | 'TRANSPORTE' | 'COMBUSTIBLE' | 'OTRO';

export interface AnticipoGasto {
  notaAprobacion?: string | null;
  id: number;
  numero: string;
  empleadoId: number;
  empleadoNombre: string;
  sucursalId?: number | null;
  importe: number;
  aplicado: number;
  devuelto: number;
  saldo: number;
  motivo: string;
  estado: EstadoAnticipo;
  fecha: string;
  motivoDecision?: string | null;
  version: number;
}

export interface Comprobante {
  tipo: TipoComprobante;
  tipoDte: string;
  numeroDocumento: string;
  codigoGeneracion?: string | null;
  fecha: string;
  proveedorDocumento: string;
  proveedorNombre: string;
  concepto: ConceptoGasto;
  descripcion: string;
  neto: number;
  iva: number;
  rentaRetenida: number;
}

export interface Rendicion {
  notaAprobacion?: string | null;
  id: number;
  numero: string;
  empleadoId: number;
  empleadoNombre: string;
  sucursalId?: number | null;
  anticipoId?: number | null;
  descripcion: string;
  estado: EstadoRendicion;
  fecha: string;
  neto: number;
  iva: number;
  rentaRetenida: number;
  pagado: number;
  aplicado: number;
  porReembolsar: number;
  motivoDecision?: string | null;
  version: number;
  comprobantes: Comprobante[];
}

export interface DineroGasto {
  version: number;
  formaPago: FormaPago;
  cuentaFinancieraId: number;
}
