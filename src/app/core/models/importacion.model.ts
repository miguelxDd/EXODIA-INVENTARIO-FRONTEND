import type { CatalogoPagina } from './catalogo.model';

export type TipoImportacion = 'PRODUCTOS' | 'TERCEROS' | 'BODEGAS' | 'UBICACIONES' | 'SALDOS_INICIALES' | 'RECEPTORES';
export type EstadoImportacion = 'VALIDADA' | 'PROCESANDO' | 'COMPLETADA' | 'CANCELADA';
export type EstadoFila = 'VALIDA' | 'INVALIDA' | 'EN_PROCESO' | 'PROCESADA' | 'FALLIDA' | 'OMITIDA';
export type FormatoArchivo = 'CSV' | 'XLSX' | 'JSON';
export type FormatoPlantilla = 'csv' | 'xlsx';
export type TipoDato = 'TEXTO' | 'ENTERO' | 'DECIMAL' | 'FECHA' | 'BOOLEANO' | 'LISTA';

export type ImportacionPagina<T> = CatalogoPagina<T>;

export interface ColumnaImportacion {
  nombre: string;
  obligatoria: boolean;
  tipo: TipoDato;
  ejemplo: string | null;
  descripcion: string | null;
  alias: string[];
  valores: string[];
}

export interface TipoImportacionInfo {
  tipo: TipoImportacion;
  descripcion: string;
  columnas: ColumnaImportacion[];
}

export interface ProgresoImportacion {
  total: number;
  validas: number;
  enProceso: number;
  procesadas: number;
  fallidas: number;
  omitidas: number;
  invalidas: number;
}

export interface Importacion {
  id: number;
  tipo: TipoImportacion;
  estado: EstadoImportacion;
  nombreArchivo: string;
  formato: FormatoArchivo;
  tamanoBytes: number;
  huella: string;
  repetidaDe: number | null;
  advertencias: string[];
  totalFilas: number;
  progreso: ProgresoImportacion;
  creadoEn: string;
  creadoPor: number;
  modificadoEn: string | null;
  version: number;
}

export interface FilaImportacion {
  id: number;
  numero: number;
  grupo: number | null;
  estado: EstadoFila;
  datos: Record<string, string>;
  errores: string[];
  mensajeDestino: string | null;
  idDestino: number | null;
  intentos: number;
}

export interface LoteImportacion {
  reclamadas: number;
  destinoNoDisponible: boolean;
  importacion: Importacion;
}

export interface OpcionesImportacion {
  hoja?: string;
  separador?: string;
  formato?: FormatoArchivo;
  mapeo?: Record<string, string>;
}

export interface ImportacionesFiltros {
  estado?: EstadoImportacion | null;
  tipo?: TipoImportacion | null;
  pagina?: number;
  tamano?: number;
}
