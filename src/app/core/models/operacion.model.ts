import { ScopeSegment } from './existencias.model';

export interface OperacionResponse {
  id: number;
  contenedorId: number;
  codigoBarras: string;
  productoId: number;
  bodegaId: number;
  ubicacionId?: number;
  unidadId: number;
  tipoOperacionCodigo: string;
  cantidad: number;
  precioUnitario?: number;
  numeroLote?: string;
  fechaVencimiento?: string;
  tipoReferencia?: string;
  referenciaId?: number;
  numeroDocumento?: string | null;
  comentarios?: string;
  fechaOperacion: string;
  costoUnitario?: number | null;
  importeCosto?: number | null;
  creadoPor?: number | null;
  ubicacionRuta?: ScopeSegment[] | null;
}
