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
  personalizable: boolean;
  columnas: ReporteColumna[];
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

export interface ReporteColumna {
  codigo: string;
  titulo: string;
  obligatoria: boolean;
}

export type TamanoPagina = 'CARTA' | 'OFICIO' | 'A4';
export type OrientacionPagina = 'VERTICAL' | 'HORIZONTAL';
export type OrigenPlantilla = 'PROPIA' | 'EMPRESA' | 'SISTEMA';
export type FormatoVistaPrevia = Extract<ReporteFormato, 'PDF' | 'XLSX'>;

export type EstiloEncabezado = 'CLASICO' | 'MODERNO' | 'COMPACTO';
export type DensidadReporte = 'COMPACTA' | 'NORMAL' | 'AMPLIA';
export type MarcaAgua = 'NINGUNA' | 'BORRADOR' | 'COPIA' | 'CONFIDENCIAL';

export interface FirmaReporte {
  cargo: string;
  nombre: string | null;
}

export interface PlantillaReporte {
  reporte: string | null;
  titulo: string | null;
  mensajeEncabezado: string | null;
  mensajePie: string | null;
  mostrarLogo: boolean | null;
  mostrarDatosEmpresa: boolean | null;
  tamanoPagina: TamanoPagina | null;
  orientacion: OrientacionPagina | null;
  columnas: string[] | null;
  firmas: FirmaReporte[] | null;
  mostrarFechaGeneracion: boolean | null;
  numerarPaginas: boolean | null;
  estiloEncabezado: EstiloEncabezado | null;
  densidad: DensidadReporte | null;
  mostrarResumen: boolean | null;
  /** `#RRGGBB`, or `MARCA` for the company brand color. */
  colorAcento: string | null;
  marcaAgua: MarcaAgua | null;
  version: number | null;
}

export type CampoPlantilla = Exclude<keyof PlantillaReporte, 'reporte' | 'version'>;

export type AjustesPlantilla = Pick<PlantillaReporte, CampoPlantilla>;

export interface PlantillaReporteResuelta {
  reporte: string | null;
  personalizable: boolean;
  propia: AjustesPlantilla | null;
  efectiva: AjustesPlantilla;
  /** What would apply without this scope's own template. */
  heredada: AjustesPlantilla;
  origen: Partial<Record<CampoPlantilla, OrigenPlantilla>>;
  columnasDisponibles: ReporteColumna[];
  version: number | null;
}
