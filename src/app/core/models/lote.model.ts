export interface LoteResponse {
  id: number;
  empresaId: number;
  numeroLote: string;
  productoId: number;
  fechaProduccion?: string;
  fechaVencimiento?: string;
  proveedorId?: number;
  estado: string;
  notas?: string;
  activo: boolean;
  creadoEn: string;
  modificadoEn?: string;
  codigoBarras?: string | null;
  creadoPor?: number | null;
}

export interface ActualizarLoteRequest {
  estado?: string;
  notas?: string;
  /** Correcting the number or the expiry requires `motivo`. */
  numeroLote?: string;
  fechaVencimiento?: string;
  motivo?: string;
}

export interface LoteFiltros {
  texto?: string;
  productoId?: number;
  estado?: string;
  pagina?: number;
  tamanio?: number;
}
