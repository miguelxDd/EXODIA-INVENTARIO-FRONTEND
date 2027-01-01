export type CodigoPolitica = 'IVA' | 'RETENCION_IVA' | 'PERCEPCION_IVA' | 'EXENTO' | 'NO_SUJETO';
export type EstadoPolitica = 'PENDIENTE' | 'VALIDADA';
export type LibroIva = 'ventas-contribuyentes' | 'ventas-consumidor' | 'compras';
export type EstadoDocumentoFiscal = 'PENDIENTE' | 'VIGENTE' | 'ANULADO' | 'RECHAZADO';
export type EstadoLiquidacion = 'BORRADOR' | 'APROBADA' | 'RECTIFICADA';

export interface PoliticaFiscal {
  notaAprobacion?: string | null;
  id: number;
  codigo: CodigoPolitica;
  tasa: number;
  montoMinimo: number | null;
  vigenteDesde: string;
  vigenteHasta: string | null;
  estado: EstadoPolitica;
  validadaPor: number | null;
}

export interface PoliticaFiscalRequest {
  codigo: CodigoPolitica;
  tasa: number;
  montoMinimo: number | null;
  vigenteDesde: string;
}

export interface TotalesFiscales {
  gravada: number;
  exenta: number;
  noSujeta: number;
  exportacion: number;
  iva: number;
  percepcion: number;
  retencion: number;
  total: number;
}

export interface DocumentoFiscal extends TotalesFiscales {
  id: number;
  tipo: string;
  codigoGeneracion: string | null;
  numeroControl: string | null;
  numeroDocumento: string | null;
  fecha: string;
  terceroNombre: string | null;
  terceroDocumento: string | null;
  terceroNrc: string | null;
  ambiente: string | null;
  estado: EstadoDocumentoFiscal;
  deducible: boolean;
  observacion: string | null;
}

export interface LibroFiscal {
  periodo: string;
  libro: string;
  congelado: boolean;
  version: number | null;
  filas: DocumentoFiscal[];
  resumenDiario: { fecha: string; desdeNumero: string | null; hastaNumero: string | null; documentos: number; totales: TotalesFiscales }[];
  totales: TotalesFiscales;
}

export interface Liquidacion {
  notaAprobacion?: string | null;
  id: number;
  periodo: string;
  numeroVersion: number;
  estado: EstadoLiquidacion;
  debito: number;
  credito: number;
  remanenteAnterior: number;
  favorAnterior: number;
  percepcionFavor: number;
  retencionFavor: number;
  percepcionEnterar: number;
  retencionEnterar: number;
  creditoAplicado: number;
  percepcionAplicada: number;
  retencionAplicada: number;
  impuesto: number;
  totalPagar: number;
  remanente: number;
  remanenteAcreditables: number;
  observaciones: string | null;
  motivoRectificacion: string | null;
  calculadaPor: number | null;
  aprobadaPor: number | null;
  aprobadaEn: string | null;
  presentacionReferencia: string | null;
  presentadaEn: string | null;
}
