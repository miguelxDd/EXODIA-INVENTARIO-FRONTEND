import { ScopeSegment } from './existencias.model';
import { RespaldoRequest } from './respaldo.model';

export type MotivoMerma = 'DANO_OPERATIVO' | 'ROTURA' | 'VENCIMIENTO' | 'RECEPCION' | 'CALIDAD' | 'AJUSTE_ADMINISTRATIVO' | 'OTRO';
export type TipoMerma = 'MANUAL' | 'AUTOMATICA' | 'POR_PRODUCTO';

export interface MermaResponse {
  id: number;
  contenedorId: number;
  cantidadMerma: number;
  tipoMerma: TipoMerma;
  motivoCodigo?: MotivoMerma | null;
  comentarios?: string | null;
  operacionId?: number | null;
  creadoEn: string;
  unidadId: number;
  contenedorCodigo: string;
  productoId: number;
  bodegaId: number;
  ubicacionId?: number | null;
  ubicacionCodigo?: string | null;
  numeroLote?: string | null;
  creadoPor?: number | null;
  ubicacionRuta?: ScopeSegment[] | null;
}

export interface EvaluacionMerma {
  contenedorId: number;
  contenedorCodigo: string;
  productoId: number;
  unidadId: number;
  bodegaId: number;
  ubicacionId?: number | null;
  ubicacionCodigo?: string | null;
  numeroLote?: string | null;
  disponible: number;
  porcentajeMaximo?: number | null;
  cantidadMaxima?: number | null;
  bloqueadaPorMermaDe?: string | null;
  exigeApartar: boolean;
  pendienteApartado: number;
  ubicacionMermaId?: number | null;
  ubicacionMermaCodigo?: string | null;
}

export interface ApartadoMerma {
  id: number;
  contenedorId: number;
  contenedorCodigo: string;
  productoId: number;
  unidadId: number;
  bodegaId: number;
  ubicacionId?: number | null;
  ubicacionCodigo?: string | null;
  numeroLote?: string | null;
  cantidad: number;
  pendiente: number;
  motivoCodigo: MotivoMerma;
  comentarios?: string | null;
  creadoEn: string;
  creadoPor?: number | null;
  ubicacionRuta?: ScopeSegment[] | null;
}

/** The container goes by id or by the scanned code, never both. */
export interface ContenedorLeido {
  contenedorId?: number;
  codigoBarras?: string;
}

export interface ApartarMermaRequest extends ContenedorLeido {
  cantidad: number;
  ubicacionId?: number;
  motivoCodigo: MotivoMerma;
  comentarios?: string;
}

export interface CrearMermaRequest extends ContenedorLeido, RespaldoRequest {
  cantidadMerma: number;
  motivoCodigo: MotivoMerma;
  comentarios?: string;
}

export interface MermaPorProductoRequest {
  productoId: number;
  bodegaId: number;
  unidadId: number;
  cantidad: number;
  motivoCodigo: MotivoMerma;
  comentarios?: string;
  loteId?: number;
  ubicacionId?: number;
  simular?: boolean;
}

export interface MermaPorProducto {
  simulado: boolean;
  cantidad: number;
  asignaciones: { contenedorId: number; codigoBarras: string; disponible: number; cantidad: number; mermaId?: number | null }[];
}

export interface ConfigMerma {
  id: number;
  productoId?: number | null;
  bodegaId?: number | null;
  tipoMerma: TipoMerma;
  porcentajeMerma?: number | null;
  cantidadFijaMerma?: number | null;
  frecuenciaDias?: number | null;
}

export interface CrearConfigMermaRequest {
  productoId?: number;
  bodegaId?: number;
  tipoMerma: TipoMerma;
  porcentajeMerma?: number;
  cantidadFijaMerma?: number;
  frecuenciaDias?: number;
}

export interface ActualizarConfigMermaRequest {
  tipoMerma?: TipoMerma;
  porcentajeMerma?: number;
  cantidadFijaMerma?: number;
  frecuenciaDias?: number;
  limpiar?: string[];
}
