import type { CatalogoPagina } from './catalogo.model';

export type EstadoOrdenCompra = 'BORRADOR' | 'APROBADA' | 'PARCIAL' | 'RECIBIDA' | 'CANCELADA';

export type ComprasPagina<T> = CatalogoPagina<T>;

export interface OrdenCompraResumen {
  id: number;
  numero: string;
  proveedorId: number;
  bodegaDestinoId: number;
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
  bodegaDestinoId: number;
  fechaEmision: string;
  fechaEntregaEsperada: string | null;
  observaciones: string | null;
  lineas: LineaOrdenCompraRequest[];
}

export interface LineaRecepcionOrdenRequest {
  productoId: number;
  cantidad: number;
}

export interface RecepcionOrdenRequest {
  lineas: LineaRecepcionOrdenRequest[];
}

export interface RecepcionOrden {
  id: number;
  ordenId: number;
  estadoOrden: EstadoOrdenCompra;
  creadoEn: string;
  creadoPor: number;
  lineas: LineaRecepcionOrdenRequest[];
}

export interface OrdenesCompraFiltros {
  estado?: EstadoOrdenCompra | null;
  proveedorId?: number | null;
  pagina?: number;
  tamano?: number;
}
