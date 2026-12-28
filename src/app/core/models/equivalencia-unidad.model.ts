export type OperacionEquivalencia = 'MULTIPLICAR' | 'DIVIDIR';

export interface EquivalenciaUnidadResponse {
  id: number;
  /** Null for a rule of the whole company. */
  productoId: number | null;
  unidadOrigenId: number;
  unidadDestinoId: number;
  factor: number;
  operacion: OperacionEquivalencia;
  activo: boolean;
  version: number;
}

export interface CrearEquivalenciaRequest {
  productoId?: number;
  unidadOrigenId: number;
  unidadDestinoId: number;
  factor: number;
  operacion: OperacionEquivalencia;
}

export interface ImportacionEquivalenciasResponse {
  importadas: EquivalenciaUnidadResponse[];
  conservadas: number;
  conflictos: { id: number; motivo: string }[];
}

/** Read-only copy that Inventory keeps; it names the rules that could not be copied. */
export interface ReglaInventario {
  id: number;
  productoId: number | null;
  unidadOrigenId: number;
  unidadOrigenCodigo: string | null;
  unidadDestinoId: number;
  unidadDestinoCodigo: string | null;
}

export interface ConfiguracionProductoInventario {
  productoId: number;
  toleranciaMerma: number | null;
}
