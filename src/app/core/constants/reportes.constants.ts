import type { ReporteFormato, TrabajoEstado } from '@core/models/reportes.model';

export type ReporteArea = 'fiscal' | 'inventario' | 'otros';

export const REPORTE_AREAS: readonly { id: ReporteArea; label: string; description: string }[] = [
  { id: 'fiscal', label: 'Fiscales', description: 'Informes que pide la normativa tributaria.' },
  { id: 'inventario', label: 'Inventario', description: 'Consulta operativa de existencias y movimientos.' },
  { id: 'otros', label: 'Otros', description: 'Más informes disponibles.' },
];

export const REPORTE_AREA_POR_CODIGO: Readonly<Record<string, ReporteArea>> = {
  'registro-control-inventarios': 'fiscal',
  'f983-inventario-fisico': 'fiscal',
  existencias: 'inventario',
  kardex: 'inventario',
};

export const REPORTE_AYUDA_FISCAL: Readonly<Record<string, string>> = {
  'registro-control-inventarios':
    'Registro permanente de entradas, salidas y saldo, con el detalle de cada operación, que el artículo 142-A del Código Tributario exige llevar sobre el inventario.',
  'f983-inventario-fisico':
    'Informe del inventario físico a la fecha de corte (formulario F-983 del Ministerio de Hacienda). Genera el CSV que se carga en su portal: revisa los avisos y el archivo antes de presentarlo.',
};

export const REPORTE_PARAMETRO_LABELS: Readonly<Record<string, string>> = {
  desde: 'Desde',
  hasta: 'Hasta',
  fechaCorte: 'Fecha de corte',
  productoId: 'Producto',
  bodegaId: 'Bodega',
};

export const REPORTE_MODULO_LABELS: Readonly<Record<string, string>> = {
  inventario: 'Inventario',
  configuracion: 'Configuración',
  catalogo: 'Catálogo',
  reportes: 'Reportes',
};

export const REPORTE_FORMATO_LABELS: Record<ReporteFormato, string> = {
  PDF: 'PDF',
  XLSX: 'Excel (XLSX)',
  CSV: 'CSV',
};

export const TRABAJO_ESTADO_LABELS: Record<TrabajoEstado, string> = {
  EN_COLA: 'En cola',
  GENERANDO: 'Generando',
  LISTO: 'Listo',
  FALLIDO: 'Fallido',
};

export const TRABAJO_ESTADO_SEVERITY: Record<TrabajoEstado, 'secondary' | 'info' | 'success' | 'danger'> = {
  EN_COLA: 'secondary',
  GENERANDO: 'info',
  LISTO: 'success',
  FALLIDO: 'danger',
};

const moduleList = (modules: readonly string[]) => modules.map(m => REPORTE_MODULO_LABELS[m] ?? m).join(' y ');

export const REPORTES_UI = {
  COMMON: {
    RETRY: 'Reintentar',
    BACK: 'Volver al catálogo',
    JOBS: 'Mis trabajos',
    CATALOG: 'Catálogo de reportes',
    LOADING: 'Cargando reportes',
    FORBIDDEN: 'Tu cuenta no tiene permiso para usar Reportes. Pídelo a un administrador de la empresa.',
    UNAVAILABLE: 'El servicio de Reportes no respondió. Inténtalo de nuevo en unos minutos.',
    MODULES_REQUIRED: (modules: readonly string[]) =>
      `Este reporte usa datos de ${moduleList(modules)}. Pide permiso en ${modules.length > 1 ? 'esos módulos' : 'ese módulo'} a un administrador de la empresa.`,
  },
  CATALOG: {
    SUBTITLE: 'Elige un informe. Se genera en segundo plano y lo descargas desde «Mis trabajos».',
    OPEN: 'Preparar',
    OPEN_ARIA: (name: string) => `Preparar el reporte ${name}`,
    NO_ACCESS: 'Sin permiso',
    FORMATS: 'Formatos',
    EMPTY: 'No hay reportes disponibles en esta empresa.',
    LOAD_ERROR: 'No se pudo cargar el catálogo de reportes.',
  },
  FORM: {
    PARAMETERS: 'Datos del reporte',
    PARAMETERS_HELP: 'Los campos con asterisco son obligatorios.',
    FORMAT: 'Formato',
    SUBMIT: 'Generar reporte',
    NOT_FOUND: 'Ese reporte no existe. Vuelve al catálogo y elige otro.',
    SELECT_WAREHOUSE: 'Todas las bodegas',
    SELECT_PRODUCT: 'Buscar por SKU o nombre',
    WAREHOUSES_ERROR: 'No se pudieron cargar las bodegas.',
    DATE_PLACEHOLDER: 'dd/mm/aaaa',
    PERIOD_ORDER: 'La fecha final no puede ser anterior a la inicial.',
    PERIOD_LENGTH: 'El período no puede superar un año.',
    SUBMIT_ERROR: 'No se pudo solicitar el reporte. Revisa los datos e inténtalo de nuevo.',
  },
  JOBS: {
    SUBTITLE: 'Reportes solicitados en esta empresa que puedes ver. Cada archivo caduca a los pocos días.',
    REFRESH: 'Actualizar',
    NEW: 'Nuevo reporte',
    EMPTY: 'Todavía no hay reportes.',
    EMPTY_HINT: 'Elige uno en el catálogo para generarlo.',
    LOAD_ERROR: 'No se pudieron cargar los trabajos.',
    AUTO_REFRESH: 'Hay reportes en curso: el estado se actualiza solo.',
    AUTO_STOPPED: 'Se detuvo la actualización automática porque el servicio no responde. Pulsa «Actualizar».',
    REQUESTED: 'Solicitado',
    EXPIRES: 'Caduca',
    ROWS: 'Filas',
    DOWNLOAD: 'Descargar',
    DOWNLOAD_ARIA: (id: number) => `Descargar el reporte ${id}`,
    RETRY_ARIA: (id: number) => `Reintentar el reporte ${id}`,
    WARNINGS: 'Revisa estos avisos antes de usar el archivo',
    EXPIRED: 'El archivo venció. Genera el reporte de nuevo.',
    FAILED: 'No se pudo generar el reporte.',
    DOWNLOAD_ERROR: 'No se pudo descargar el archivo. Inténtalo de nuevo.',
    NOT_READY: 'El reporte todavía no está listo. Actualiza la lista.',
    RETRIED: 'Volvimos a solicitar el reporte.',
    RETRY_ERROR: 'No se pudo volver a solicitar el reporte.',
    GENERATE_AGAIN: 'Generar de nuevo',
    NUMBERED: (id: number) => `Solicitud ${id}`,
  },
} as const;
