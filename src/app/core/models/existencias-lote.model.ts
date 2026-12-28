import { PaginaResponse } from './api-response.model';
import { ScopeMovement, ScopeSegment } from './existencias.model';

export type LotExpiryState = 'VIGENTE' | 'POR_VENCER' | 'VENCIDO' | 'SIN_VENCIMIENTO';

export interface LotStockRow {
  loteId: number;
  numeroLote: string;
  productoId: number;
  productoSku?: string | null;
  productoNombre?: string | null;
  bodegaId: number;
  bodegaNombre: string;
  unidadId: number;
  unidadNombre: string;
  saldo: number;
  reservado: number;
  disponible: number;
  valor: number;
  fechaVencimiento?: string | null;
  diasParaVencer?: number | null;
  estado: LotExpiryState;
  contenedores: number;
}

export interface LotStockTotal {
  unidadId: number;
  unidadNombre: string;
  filas: number;
  saldo: number;
  reservado: number;
  disponible: number;
  valor: number;
}

export interface LotStockPage {
  lotes: PaginaResponse<LotStockRow>;
  totales: LotStockTotal[];
}

export interface LotStockFilters {
  loteId?: number;
  productoId?: number;
  bodegaId?: number;
  numeroLote?: string;
  estado?: LotExpiryState;
  incluirAgotados?: boolean;
  pagina?: number;
  tamanio?: number;
}

export interface LotContainer {
  contenedorId: number;
  codigoBarras: string;
  bodegaId: number;
  unidadId: number;
  unidadNombre: string;
  estadoContenedor: string;
  saldo: number;
  reservado: number;
  disponible: number;
  ruta: ScopeSegment[];
  sscc?: string | null;
}

export interface LotOrigin {
  recepcionId: number;
  numeroRecepcion: string;
  proveedorId?: number | null;
  contenedorId: number;
  codigoContenedor: string;
  cantidad: number;
  unidadId: number;
  fecha: string;
}

export interface LotSale {
  ventaId: number;
  salida: 'AJUSTE_VENTA' | 'PICKING';
  salidaId?: number | null;
  operacionId: number;
  codigoContenedor: string;
  cantidad: number;
  fecha: string;
}

export interface LotTrace {
  lote: {
    id: number;
    productoId: number;
    numeroLote: string;
    codigoBarras: string;
    estado: string;
    fechaProduccion?: string | null;
    fechaVencimiento?: string | null;
  };
  origen: LotOrigin[];
  movimientos: PaginaResponse<ScopeMovement>;
  ventas: LotSale[];
}
