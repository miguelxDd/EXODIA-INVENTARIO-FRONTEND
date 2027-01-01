export type EstadoInspeccion = 'NO_REQUIERE' | 'PENDIENTE' | 'PARCIAL' | 'RESUELTA';
export type CriterioInspeccion = 'PRODUCTO' | 'CATEGORIA' | 'PROVEEDOR';

export interface ReglaInspeccion {
  id: number;
  criterio: CriterioInspeccion;
  referenciaId: number;
  motivo: string | null;
}

export interface LineaInspeccion {
  id: number;
  lineaRecepcionId: number;
  lineaOrdenId: number;
  productoId: number;
  cantidad: number;
  aceptada: number;
  rechazada: number;
  porInspeccionar: number;
}

export interface ActaInspeccion {
  id: number;
  observacion: string;
  inspector: number;
  creadoEn: string;
  evidencia: string | null;
  evidenciaSha256: string | null;
  lineas: { lineaId: number; aceptada: number; rechazada: number; motivo: string | null }[];
}

export interface InspeccionRecepcion {
  id: number;
  numero: string;
  ordenId: number;
  recepcionId: number;
  sucursalId: number | null;
  estado: EstadoInspeccion;
  version: number;
  reposicionAutorizada: boolean;
  devolucionId: number | null;
  creadoEn: string;
  lineas: LineaInspeccion[];
  actas: ActaInspeccion[];
}

export interface ActaInspeccionRequest {
  version: number;
  observacion: string;
  lineas: { lineaId: number; aceptada: number; rechazada: number; motivo?: string }[];
  evidencia?: { nombre: string; tipo: string; contenido: string };
}
