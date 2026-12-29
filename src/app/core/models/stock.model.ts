export interface ContenedorStockResponse {
  contenedorId: number;
  codigoBarras: string;
  sscc?: string | null;
  productoId: number;
  proveedorId?: number;
  unidadId: number;
  bodegaId: number;
  ubicacionId?: number;
  precioUnitario?: number;
  numeroLote?: string;
  fechaVencimiento?: string;
  estadoCodigo: string;
  stockCantidad: number;
  cantidadReservada?: number;
  cantidadDisponible?: number;
  /** Only the consolidated query sends these. */
  valor?: number | null;
  productoSku?: string | null;
  productoNombre?: string | null;
}

export interface ProductoBodegaStockResponse {
  productoId: number;
  bodegaId: number;
  unidadId: number;
  stockCantidad: number;
  costoPromedio?: number | null;
}

export interface TotalStockResponse {
  contenedores: number;
  /** Ausente sin la acción de ver costos. */
  valorTotal?: number;
}

export interface DisponibleProducto {
  productoId: number;
  unidadId: number;
  disponible: number;
}
