import { LineaOrdenCompraRequest } from './compras.model';

export type EstadoContratoSuministro = 'BORRADOR' | 'VIGENTE' | 'SUSPENDIDO' | 'TERMINADO';

export interface LineaContrato {
  id: number;
  productoId: number;
  unidadId: number | null;
  presentacionId: number | null;
  unidadNombre: string | null;
  precio: number;
  cantidadMaxima: number | null;
  ordenado: number;
}

export interface ContratoSuministro {
  id: number;
  numero: string;
  proveedorId: number;
  proveedorNombre?: string | null;
  sucursalId: number | null;
  objeto: string;
  fechaInicio: string;
  fechaFin: string;
  vencido: boolean;
  techoMonto: number | null;
  ordenado: number;
  recibido: number;
  facturado: number;
  disponible: number | null;
  estado: EstadoContratoSuministro;
  aprobadoPor: number | null;
  aprobadoEn: string | null;
  motivoEstado: string | null;
  version: number;
  lineas: LineaContrato[];
}

export interface LineaContratoRequest {
  productoId: number;
  unidadId?: number;
  presentacionId?: number;
  precio: number;
  cantidadMaxima?: number;
}

export interface ContratoSuministroRequest {
  version?: number;
  proveedorId: number;
  sucursalId?: number;
  objeto: string;
  fechaInicio: string;
  fechaFin: string;
  techoMonto?: number;
  lineas: LineaContratoRequest[];
}

export interface AdendaRequest {
  version: number;
  motivo: string;
  techoMonto?: number;
  fechaFin?: string;
  lineas?: LineaContratoRequest[];
}

export interface Adenda {
  id: number;
  numero: number;
  motivo: string;
  cambios: { techoMonto?: number | null; fechaFin?: string | null; lineas?: LineaContratoRequest[] | null };
  estado: string;
  propuestaPor: number;
  propuestaEn: string;
  resueltaPor: number | null;
  resueltaEn: string | null;
}

export interface LiberacionContrato {
  ordenId: number;
  numero: string;
  estado: string;
  total: number;
  fechaEmision: string;
}

export interface LiberacionRequest {
  fechaEmision: string;
  sucursalId?: number;
  bodegaDestinoId?: number;
  fechaEntregaEsperada?: string;
  observaciones?: string;
  lineas?: { lineaId: number; cantidad: number }[];
  otras?: LineaOrdenCompraRequest[];
}
