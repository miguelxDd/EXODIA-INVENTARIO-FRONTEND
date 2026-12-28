export interface OrdenPickingResponse {
  id: number;
  numeroOrden: string;
  bodegaId: number;
  tipoPicking: string;
  tipoReferencia?: string;
  referenciaId?: number;
  estado: string;
  motivoCierre?: string;
  comentarios?: string;
  lineas: PickingLineaResponse[];
  creadoEn: string;
  creadoPor?: number | null;
}

export interface PickingLineaResponse {
  id: number;
  productoId: number;
  unidadId: number;
  cantidadSolicitada: number;
  cantidadPickeada?: number;
  cantidadPendiente: number;
  contenedorSolicitadoId?: number;
  contenedorId?: number;
  operacionId?: number;
  asignaciones: PickingLineaAsignacionResponse[];
}

export interface PickingLineaAsignacionResponse {
  id: number;
  contenedorId: number;
  codigoBarras: string;
  cantidadPickeada: number;
  operacionId?: number;
}

export interface CrearOrdenPickingRequest {
  bodegaId: number;
  tipoPicking: string;
  tipoReferencia?: string;
  referenciaId?: number;
  comentarios?: string;
  lineas: PickingLineaRequest[];
}

export interface PickingLineaRequest {
  productoId: number;
  unidadId: number;
  cantidadSolicitada: number;
  contenedorId?: number;
}

export interface SurtirPickingRequest {
  contenedorId: number;
  cantidad: number;
}

export interface PickingReservaResponse {
  reservaId: number;
  productoId: number;
  contenedorId: number;
  codigoBarras: string;
  ubicacionId?: number | null;
  ubicacionCodigo?: string | null;
  cantidadPendiente: number;
}
