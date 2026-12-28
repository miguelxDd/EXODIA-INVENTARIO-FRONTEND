export interface ConvertirContenedorRequest {
  contenedorId: number;
  unidadDestinoId: number;
  cantidadOrigen: number;
  comentarios?: string;
}

export interface ConversionContenedorResponse {
  codigoBarrasOrigen: string;
  codigoBarrasDestino: string;
  cantidadDestino: number;
  conversionTotal: boolean;
}

export interface RangoEtiquetasRequest {
  cantidad: number;
  simbologia: string;
}

export interface RangoEtiquetasResponse {
  desde: string;
  hasta: string;
  codigos: string[];
  zpl: string;
}
