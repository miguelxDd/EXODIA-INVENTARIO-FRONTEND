export interface UbicacionResponse {
  id: number;
  bodegaId: number;
  codigo: string;
  nombre: string;
  codigoBarras?: string;
  tipoUbicacion?: string;
  zona?: string;
  subzona?: string;
  pasillo?: string;
  estante?: string;
  nivel?: string;
  posicion?: string;
  tipoZona?: string;
  ambiente?: string;
  anchoCm?: number;
  altoCm?: number;
  profundidadCm?: number;
  volumenMaximoM3?: number;
  pesoMaximoKg?: number;
  permitePicking?: boolean;
  permiteReserva?: boolean;
  permiteCuarentena?: boolean;
  nodoId?: number | null;
  nodoCodigo?: string | null;
  maximoContenedores?: number | null;
  /** Readable route of the structure node; null without a node. */
  ruta?: string | null;
  activo?: boolean;
}

export interface CrearUbicacionRequest {
  bodegaId: number;
  /** Optional with a node and a position: the server suggests it. */
  codigo?: string;
  nombre?: string;
  codigoBarras?: string;
  tipoUbicacion?: string;
  zona?: string;
  subzona?: string;
  pasillo?: string;
  estante?: string;
  nivel?: string;
  posicion?: string;
  tipoZona?: string;
  ambiente?: string;
  anchoCm?: number;
  altoCm?: number;
  profundidadCm?: number;
  volumenMaximoM3?: number;
  pesoMaximoKg?: number;
  permitePicking?: boolean;
  permiteReserva?: boolean;
  permiteCuarentena?: boolean;
  nodoId?: number;
  maximoContenedores?: number;
  crearNodos?: boolean;
}

export interface ActualizarUbicacionRequest {
  nombre?: string;
  codigoBarras?: string;
  tipoUbicacion?: string;
  zona?: string;
  subzona?: string;
  pasillo?: string;
  estante?: string;
  nivel?: string;
  posicion?: string;
  tipoZona?: string;
  ambiente?: string;
  anchoCm?: number;
  altoCm?: number;
  profundidadCm?: number;
  volumenMaximoM3?: number;
  pesoMaximoKg?: number;
  permitePicking?: boolean;
  permiteReserva?: boolean;
  permiteCuarentena?: boolean;
  nodoId?: number;
  maximoContenedores?: number;
  /** Fields to empty; a field cannot be sent and emptied at once. */
  limpiar?: string[];
  crearNodos?: boolean;
}

export interface NodoPorCrear {
  tipo: string;
  codigo: string;
  segmento: string;
}

export interface VistaPreviaUbicacion {
  codigo: string;
  nombre: string;
  codigoBarras?: string | null;
  codigoOcupado: boolean;
  nodoId?: number | null;
  ruta?: string | null;
  nodosACrear: NodoPorCrear[];
}

export interface BuscarUbicacionesFiltros {
  texto?: string;
  bodegaId?: number;
  tipoUbicacion?: string;
  tipoZona?: string;
  page: number;
  size: number;
}

export type LabelOwner = 'ubicaciones' | 'nodos';
export type ReplaceReason = 'DANADA' | 'PERDIDA' | 'RECODIFICACION';

export interface ReemplazarEtiquetaRequest {
  motivo: ReplaceReason;
  codigoNuevo?: string;
  comentarios?: string;
}

export interface EtiquetaReemplazo {
  codigoAnterior: string;
  codigoNuevo: string;
  motivo: ReplaceReason;
  comentarios?: string | null;
  fecha: string;
  usuarioId?: number | null;
}

export interface EtiquetasBodega {
  nodos: number;
  ubicaciones: number;
  total: number;
}
