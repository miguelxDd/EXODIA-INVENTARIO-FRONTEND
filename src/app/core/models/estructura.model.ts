export type NodeType = 'ZONA' | 'PASILLO' | 'ESTANTE' | 'NIVEL';

export interface NodoResponse {
  id: number;
  bodegaId: number;
  padreId?: number | null;
  tipo: NodeType;
  segmento: string;
  codigo: string;
  nombre: string;
  codigoBarras: string;
  orden: number;
  activo: boolean;
  version: number;
}

export interface NodoArbolResponse {
  nodo: NodoResponse;
  ubicaciones: number;
  hijos: NodoArbolResponse[];
}

export interface NodoResumen {
  nodosDescendientes: number;
  ubicaciones: number;
  contenedores: number;
  cantidad: number;
}

export interface NodoDetalleResponse {
  nodo: NodoResponse;
  ruta: string;
  cadena: NodoResponse[];
  hijos: NodoResponse[];
  resumen: NodoResumen;
}

export interface CrearNodoRequest {
  bodegaId: number;
  padreId?: number;
  tipo: NodeType;
  segmento: string;
  nombre?: string;
  codigoBarras?: string;
  orden?: number;
}

export interface ActualizarNodoRequest {
  version: number;
  nombre?: string;
  codigoBarras?: string;
  orden?: number;
}

export interface CrearUbicacionEnNodoRequest {
  codigo?: string;
  posicion?: string;
  nombre?: string;
  codigoBarras?: string;
  tipoUbicacion?: string;
  tipoZona?: string;
  ambiente?: string;
}

export interface GeneracionNivelRequest {
  tipo: NodeType;
  cantidad: number;
  prefijo?: string;
  desde?: number;
  digitos?: number;
}

export interface GeneracionUbicacionesRequest {
  cantidad: number;
  prefijo?: string;
  desde?: number;
  digitos?: number;
  tipoUbicacion?: string;
  tipoZona?: string;
  ambiente?: string;
}

export interface GenerarEstructuraRequest {
  padreId?: number;
  simular?: boolean;
  niveles: GeneracionNivelRequest[];
  ubicaciones?: GeneracionUbicacionesRequest;
}

export interface GeneracionDetalle {
  tipo: NodeType | 'UBICACION';
  creados: number;
  existentes: number;
}

export interface GeneracionEstructuraResponse {
  simulada: boolean;
  total: number;
  creados: number;
  existentes: number;
  detalle: GeneracionDetalle[];
  muestra: string[];
}

export type LabelSymbology = 'CODE_128' | 'QR' | 'GS1_128' | 'ITF_14' | 'GS1_DATA_MATRIX';
export type LabelTemplate = 'lote-gs1' | 'logistica-gs1';

export interface EtiquetaLoteRequest {
  nodoIds?: number[];
  ubicacionIds?: number[];
  raizNodoId?: number;
  incluirNodos?: boolean;
  incluirUbicaciones?: boolean;
  simbologia?: LabelSymbology;
  contenedorIds?: number[];
  recepcionId?: number;
}
