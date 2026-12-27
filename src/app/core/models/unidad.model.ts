export type Magnitud = 'CONTEO' | 'MASA' | 'VOLUMEN' | 'LONGITUD' | 'AREA' | 'OTRA';

export interface UnidadResponse {
  id: number;
  codigo: string;
  nombre: string;
  abreviatura?: string | null;
  magnitud: Magnitud;
  factorReferencia: number | null;
  decimales: number;
  codigoMh: number | null;
  estandar: string | null;
  activo: boolean;
  version: number;
}

export interface UnidadRequest {
  codigo: string;
  nombre: string;
  abreviatura: string | null;
  estandar: string | null;
  magnitud: Magnitud | null;
  // Sent as text so the 12 decimals survive the trip.
  factorReferencia: string | null;
  decimales: number | null;
  codigoMh: number | null;
}

export interface UnidadEstandarResponse {
  estandar: string;
  codigo: string;
  nombre: string;
  abreviatura: string;
  magnitud: Magnitud;
  factorReferencia: number;
  decimales: number;
  codigoMh: number;
  unidadId: number | null;
}

export interface ConversionEntreUnidades {
  desdeId: number;
  haciaId: number;
  cantidad: number;
  factor: number;
  resultado: number;
}

export interface ImportacionUnidadesResponse {
  importadas: UnidadResponse[];
  conservadas: number;
  conflictos: { id: number; codigo: string; motivo: string }[];
}
