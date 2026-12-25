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
  cantidad: number;
  precioUnitario: number;
  cantidadRecibida: number;
  saldo: number;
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
