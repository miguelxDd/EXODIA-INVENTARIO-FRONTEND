export interface ReservaResponse {
  id: number;
  contenedorId: number;
  codigoBarras: string;
  productoId: number;
  bodegaId: number;
  cantidadReservada: number;
  cantidadCumplida?: number;
  cantidadPendiente?: number;
  estado: string;
  tipoReferencia?: string;
  referenciaId?: number;
  fechaExpiracion?: string;
  creadoEn: string;
  creadoPor?: number | null;
}

export interface ReservaFiltros {
  estado?: string[];
  bodegaId?: number;
  productoId?: number;
  tipoReferencia?: string;
  referenciaId?: number;
  pagina?: number;
  tamanio?: number;
}
