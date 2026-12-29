import type { CatalogoPagina } from './catalogo.model';

export type EstadoOrdenCompra = 'BORRADOR' | 'APROBADA' | 'PARCIAL' | 'RECIBIDA' | 'CANCELADA' | 'CERRADA';

export type ComprasPagina<T> = CatalogoPagina<T>;

// Names the server could not read come as null.
export interface SucursalOrden {
  id: number;
  nombre: string | null;
  codigo: string | null;
}

export interface BodegaDestino {
  id: number;
  codigo: string | null;
  nombre: string | null;
}

export interface OrdenCompraResumen {
  id: number;
  numero: string;
  proveedorId: number;
  sucursal?: SucursalOrden | null;
  bodegaDestinoId: number | null;
  bodegaDestino?: BodegaDestino | null;
  fechaEmision: string;
  fechaEntregaEsperada: string | null;
  estado: EstadoOrdenCompra;
  total: number;
  saldoPendiente: number;
  version: number;
}

export interface LineaOrdenCompra {
  id: number;
  productoId: number;
  unidadId?: number | null;
  presentacionId?: number | null;
  unidadNombre?: string | null;
  factor?: number;
  unidadBaseId?: number;
  cantidad: number;
  cantidadBase?: number;
  precioUnitario: number;
  precioBase?: number;
  cantidadRecibida: number;
  recibidaBase?: number;
  saldo: number;
  // Pending in the base unit: what a reception declares.
  saldoBase?: number;
}

export interface OrdenCompra extends OrdenCompraResumen {
  observaciones: string | null;
  creadoEn: string;
  creadoPor: number;
  modificadoEn: string | null;
  modificadoPor: number | null;
  lineas: LineaOrdenCompra[];
  motivoCierre?: string | null;
  cerradaEn?: string | null;
}

export interface LineaOrdenCompraRequest {
  productoId: number;
  unidadId?: number;
  presentacionId?: number;
  cantidad: number;
  precioUnitario: number;
}

export interface OrdenCompraRequest {
  proveedorId: number;
  // Omitted: the order keeps its branch, or takes the head office when new.
  sucursalId?: number;
  bodegaDestinoId: number | null;
  fechaEmision: string;
  fechaEntregaEsperada: string | null;
  observaciones: string | null;
  lineas: LineaOrdenCompraRequest[];
}

export interface LineaRecepcionOrdenRequest {
  productoId: number;
  cantidad: number;
}

export type EstadoRecepcionOrden = 'POR_CONFIRMAR' | 'CONFIRMADA' | 'ANULADA';

/** A receipt Compras noted when Inventario asked for it. */
export interface RecepcionOrden {
  id: number;
  ordenId: number;
  estado: EstadoRecepcionOrden;
  estadoOrden: EstadoOrdenCompra;
  creadoEn: string;
  creadoPor: number;
  lineas: LineaRecepcionOrdenRequest[];
}

export interface OrdenesCompraFiltros {
  estado?: EstadoOrdenCompra | null;
  proveedorId?: number | null;
  sucursalId?: number | null;
  pagina?: number;
  tamano?: number;
}
