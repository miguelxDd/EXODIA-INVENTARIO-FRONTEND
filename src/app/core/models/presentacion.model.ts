export interface PresentacionResponse {
  id: number;
  productoId: number;
  nombre: string;
  factor: number;
  codigoBarras: string | null;
  gtin14?: string | null;
  paraCompra: boolean;
  paraVenta: boolean;
  codigoMh: number;
  activo: boolean;
  version: number;
}

export interface PresentacionRequest {
  nombre: string;
  factor: number;
  codigoBarras: string | null;
  paraCompra: boolean;
  paraVenta: boolean;
  codigoMh: number | null;
}

export interface EquivalenciaResponse {
  unidadId: number | null;
  presentacionId: number | null;
  // Null while the base unit has not been imported into Catalog.
  nombre: string | null;
  factor: number;
  codigoMh: number | null;
  decimales: number | null;
  paraCompra: boolean;
  paraVenta: boolean;
}

export interface EquivalenciasProductoResponse {
  productoId: number;
  unidadBaseId: number;
  decimales: number | null;
  opciones: EquivalenciaResponse[];
}

export interface CantidadBaseResponse {
  productoId: number;
  unidadId: number | null;
  presentacionId: number | null;
  cantidad: number;
  factor: number;
  cantidadBase: number;
  unidadBaseId: number;
  decimales: number;
}

export type UsoUnidad = 'compra' | 'venta';

export interface OpcionUnidad {
  unidadId?: number | null;
  presentacionId?: number | null;
}

export interface UnidadSeleccion {
  unidadId?: number;
  presentacionId?: number;
  nombre: string;
  factor: number;
  // Decimals a captured quantity admits in this option.
  decimales: number;
  // Null until there is a quantity the server accepts.
  cantidadBase: number | null;
  error: string | null;
}
