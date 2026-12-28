export type StockLevel = 'DEBAJO' | 'EN_RANGO' | 'ARRIBA';

export interface MaximoMinimoResponse {
  id: number;
  productoId: number;
  bodegaId: number;
  unidadId: number;
  stockMinimo: number;
  stockMaximo: number;
  puntoReorden?: number | null;
  stockActualCalculado: number;
  ultimaVerificacion?: string | null;
  activo: boolean;
  estado: StockLevel;
}

export interface ResumenMaximoMinimoResponse {
  total: number;
  debajo: number;
  enRango: number;
  arriba: number;
}

export interface MaximoMinimoValues {
  stockMinimo: number;
  stockMaximo: number;
  puntoReorden?: number;
  /** Only `puntoReorden` can be emptied. */
  limpiar?: string[];
}

export interface CrearMaximoMinimoRequest extends MaximoMinimoValues {
  productoId: number;
  bodegaId: number;
  unidadId: number;
}

export interface MaximoMinimoFiltros {
  bodegaId?: number;
  productoId?: number;
  estado?: StockLevel;
}
