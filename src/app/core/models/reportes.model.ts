export type ReporteFormato = 'PDF' | 'XLSX' | 'CSV';
export type ReporteParametroTipo = 'FECHA' | 'ENTERO';
export type TrabajoEstado = 'EN_COLA' | 'GENERANDO' | 'LISTO' | 'FALLIDO';

export interface ReporteParametro {
  nombre: string;
  tipo: ReporteParametroTipo;
  obligatorio: boolean;
  descripcion: string;
}

export interface ReporteDefinicion {
  codigo: string;
  nombre: string;
  descripcion: string;
  formatos: ReporteFormato[];
  parametros: ReporteParametro[];
  modulos: string[];
  permitido: boolean;
}

export interface SolicitudReporte {
  reporte: string;
  formato: ReporteFormato;
  parametros: Record<string, string>;
}

export interface TrabajoReporte {
  id: number;
  reporte: string;
  formato: ReporteFormato;
  parametros: Record<string, string>;
  estado: TrabajoEstado;
  mensaje: string | null;
  advertencias: string[] | null;
  filas: number | null;
  archivo: string | null;
  disponible: boolean;
  usuarioId: number;
  creadoEn: string;
  terminadoEn: string | null;
  expiraEn: string | null;
}

export interface TrabajoReportePagina {
  contenido: TrabajoReporte[];
  pagina: number;
  tamano: number;
  total: number;
}
