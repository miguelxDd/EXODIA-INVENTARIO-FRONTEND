import type {
  DensidadReporte, EstiloEncabezado, MarcaAgua, OrientacionPagina, ReporteFormato, TamanoPagina, TrabajoEstado,
} from '@core/models/reportes.model';

export type ReporteArea = 'fiscal' | 'financiero' | 'inventario' | 'otros';

export const REPORTE_AREAS: readonly { id: ReporteArea; label: string; description: string }[] = [
  { id: 'fiscal', label: 'Fiscales', description: 'Informes que pide la normativa tributaria.' },
  { id: 'financiero', label: 'Financieros', description: 'Estados financieros a partir del mayor.' },
  { id: 'inventario', label: 'Inventario', description: 'Consulta operativa de existencias y movimientos.' },
  { id: 'otros', label: 'Otros', description: 'Más informes disponibles.' },
];

export const REPORTE_AREA_POR_CODIGO: Readonly<Record<string, ReporteArea>> = {
  'registro-control-inventarios': 'fiscal',
  'libro-iva-ventas-contribuyentes': 'fiscal',
  'libro-iva-ventas-consumidor': 'fiscal',
  'libro-iva-compras': 'fiscal',
  'balance-general': 'financiero',
  'estado-resultados': 'financiero',
  'f983-inventario-fisico': 'fiscal',
  existencias: 'inventario',
  kardex: 'inventario',
  'auxiliar-inventario': 'inventario',
  'valorizacion-inventario': 'inventario',
  'existencias-a-fecha': 'inventario',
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
  sucursalId: 'Sucursal',
  anio: 'Año',
  mes: 'Mes',
  libroId: 'Libro contable',
  comparativo: 'Comparar con la fecha',
  comparativoDesde: 'Comparar desde',
  comparativoHasta: 'Comparar hasta',
};

export const REPORTE_MODULO_LABELS: Readonly<Record<string, string>> = {
  inventario: 'Inventario',
  configuracion: 'Configuración',
  catalogo: 'Catálogo',
  reportes: 'Reportes',
  tributacion: 'Tributación',
  contabilidad: 'Contabilidad',
};

export const REPORTE_MESES: readonly { value: number; label: string }[] = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
].map((label, i) => ({ value: i + 1, label }));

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

export const REPORTE_NO_PERSONALIZABLE_MOTIVO: Readonly<Record<string, string>> = {
  'f983-inventario-fisico': 'Formato fijo de Hacienda',
};

export const REPORTE_COLUMNA_OBLIGATORIA_MOTIVO: Readonly<Record<string, string>> = {
  'registro-control-inventarios': 'Exigida por el art. 142-A del Código Tributario',
};

export const REPORTE_DATOS_EMPRESA_OBLIGATORIOS_MOTIVO: Readonly<Record<string, string>> = {
  'registro-control-inventarios': 'Exigidos por el art. 142-A: el registro lleva nombre, NIT y NRC del contribuyente',
};

export const TAMANO_PAGINA_OPTIONS: readonly { value: TamanoPagina; label: string; hint: string }[] = [
  { value: 'CARTA', label: 'Carta', hint: '21,6 × 27,9 cm' },
  { value: 'OFICIO', label: 'Oficio', hint: '21,6 × 33 cm (8,5 × 13 in)' },
  { value: 'A4', label: 'A4', hint: '21 × 29,7 cm' },
];

export const ORIENTACION_OPTIONS: readonly { value: OrientacionPagina; label: string }[] = [
  { value: 'VERTICAL', label: 'Vertical' },
  { value: 'HORIZONTAL', label: 'Horizontal' },
];

export const ESTILO_ENCABEZADO_OPTIONS: readonly { value: EstiloEncabezado; label: string; hint: string }[] = [
  { value: 'MODERNO', label: 'Moderno', hint: 'Empresa a la izquierda, título a la derecha' },
  { value: 'CLASICO', label: 'Clásico', hint: 'Centrado, con filete doble' },
  { value: 'COMPACTO', label: 'Compacto', hint: 'Una franja: caben más filas' },
];

export const DENSIDAD_OPTIONS: readonly { value: DensidadReporte; label: string }[] = [
  { value: 'COMPACTA', label: 'Compacta' },
  { value: 'NORMAL', label: 'Normal' },
  { value: 'AMPLIA', label: 'Amplia' },
];

export const MARCA_AGUA_OPTIONS: readonly { value: MarcaAgua; label: string }[] = [
  { value: 'NINGUNA', label: 'Ninguna' },
  { value: 'BORRADOR', label: 'Borrador' },
  { value: 'COPIA', label: 'Copia' },
  { value: 'CONFIDENCIAL', label: 'Confidencial' },
];

export const COLOR_ACENTO_MUESTRAS: readonly { value: string; label: string }[] = [
  { value: '#1F3A5F', label: 'Azul marino' },
  { value: '#1D4ED8', label: 'Azul' },
  { value: '#0F766E', label: 'Verde azulado' },
  { value: '#166534', label: 'Verde' },
  { value: '#B45309', label: 'Ámbar oscuro' },
  { value: '#B03A2E', label: 'Rojo ladrillo' },
  { value: '#6D28D9', label: 'Violeta' },
  { value: '#334155', label: 'Grafito' },
];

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
    CUSTOMIZE: 'Personalizar',
    CUSTOMIZE_ARIA: (name: string) => `Personalizar la presentación de ${name}`,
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
    MAIN_BOOK: 'Libro principal',
    SELECT_MONTH: 'Elige el mes',
    BOOKS_ERROR: 'No se pudieron cargar los libros contables; el reporte usará el libro principal.',
    SELECT_BRANCH: 'Todas mis sucursales',
    BRANCHES_ERROR: 'No se pudieron cargar las sucursales. Sin elegir, el reporte incluye todas las tuyas.',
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
    BOOK_UNAVAILABLE: 'Libro no disponible',
    BRANCH_UNAVAILABLE: 'Sucursal no disponible',
    SCOPE_NOTE: 'Tu alcance es limitado: solo ves tus propios reportes generados con el alcance que tienes ahora. Si cambió, pídelos de nuevo.',
    AUTO_REFRESH: 'Hay reportes en curso: el estado se actualiza solo.',
    AUTO_STOPPED: 'Se detuvo la actualización automática porque el servicio no responde. Pulsa «Actualizar».',
    REQUESTED: 'Solicitado',
    EXPIRES: 'Caduca',
    ROWS: 'Filas',
    DOWNLOAD: 'Descargar',
    DOWNLOAD_ARIA: (report: string) => `Descargar ${report}`,
    RETRY_ARIA: (report: string) => `Volver a generar ${report}`,
    WARNINGS: 'Revisa estos avisos antes de usar el archivo',
    EXPIRED: 'El archivo venció. Genera el reporte de nuevo.',
    FAILED: 'No se pudo generar el reporte.',
    DOWNLOAD_ERROR: 'No se pudo descargar el archivo. Inténtalo de nuevo.',
    NOT_READY: 'El reporte todavía no está listo. Actualiza la lista.',
    RETRIED: 'Volvimos a solicitar el reporte.',
    RETRY_ERROR: 'No se pudo volver a solicitar el reporte.',
    GENERATE_AGAIN: 'Generar de nuevo',
  },
  TEMPLATES: {
    TITLE: 'Personalización de reportes',
    SUBTITLE: 'Diseña cómo salen los reportes. Lo que no cambies se hereda de la empresa o del sistema.',
    LOAD_ERROR: 'No se pudo cargar la personalización.',
    SCOPE: 'Alcance',
    SCOPE_HINT: 'Elige si cambias todos los reportes de la empresa o uno en particular; el reporte hereda lo que no cambies.',
    SCOPE_COMPANY: 'Todos los reportes (empresa)',
    SCOPE_NOT_CUSTOMIZABLE: 'Formato fijo',
    SCOPE_UNAVAILABLE: (name: string, reason: string) => `«${name}» no se puede personalizar (${reason}). Se muestra la personalización de la empresa.`,
    LOADING: 'Cargando la personalización',
    SECTIONS: {
      STYLE: 'Estilo',
      HEADER: 'Encabezado y pie',
      PAGE: 'Página',
      COLUMNS: 'Columnas',
      COLUMNS_HELP: 'Arrastra las filas o usa las flechas para ordenarlas. Solo se imprimen las visibles.',
      SUMMARY: 'Resumen',
      SIGNATURES: 'Firmas',
      SIGNATURES_HELP: 'Hasta tres bloques de firma al final del reporte.',
    },
    OWN_COUNT: (n: number) => n === 1 ? '1 propio' : `${n} propios`,
    INHERITED_ALL: 'Heredado',
    COLUMNS_BY_REPORT: 'Las columnas se eligen en cada reporte: cambia el alcance para ordenarlas.',
    STYLE: {
      HEADER_STYLE: 'Estilo de encabezado',
      DENSITY: 'Densidad de la tabla',
      DENSITY_HINT: 'Tamaño de letra y espacio entre filas del PDF.',
      ACCENT: 'Color de acento',
      ACCENT_HINT: 'Los colores claros se oscurecen al imprimir para que se lean.',
      ACCENT_BRAND: 'Color de la marca',
      ACCENT_BRAND_NONE: 'Si la empresa no tiene color de marca, sale en gris.',
      ACCENT_CUSTOM: 'Color propio',
      ACCENT_SWATCHES: 'Colores sugeridos',
      ACCENT_PICKER: 'Elegir un color',
      ACCENT_HEX: 'Código del color',
      ACCENT_INVALID: 'Escribe un color como #1F3A5F.',
      WATERMARK: 'Marca de agua',
      WATERMARK_HINT: 'Texto tenue en diagonal en cada página del PDF.',
      SAMPLE_TITLE: 'Kardex',
      SAMPLE_COMPANY: 'Tu empresa',
    },
    SUMMARY: {
      SHOW: 'Mostrar las cifras clave',
      HINT: 'Franja con saldos, entradas, salidas, valor o conteos antes de la tabla (PDF y Excel). Cada cifra sale si su columna está visible.',
    },
    FIELDS: {
      TITLE: 'Título del reporte',
      HEADER: 'Mensaje de encabezado',
      FOOTER: 'Mensaje de pie de página',
      LOGO: 'Mostrar el logo',
      COMPANY_DATA: 'Mostrar los datos de la empresa',
      COMPANY_DATA_HINT: 'Nombre, NIT, NRC, dirección y teléfono de la empresa.',
      PAGE_SIZE: 'Tamaño de página',
      ORIENTATION: 'Orientación',
      GENERATED_AT: 'Mostrar la fecha de generación',
      PAGE_NUMBERS: 'Numerar las páginas',
      POSITION: 'Cargo',
      NAME: 'Nombre',
      NAME_HINT: 'Opcional: si lo dejas vacío queda la línea para escribirlo a mano.',
    },
    ORIGIN: {
      PROPIA: 'Personalizado aquí',
      EMPRESA: 'Heredado de la empresa',
      SISTEMA: 'Heredado del sistema',
    },
    NO_MESSAGE: 'Sin mensaje',
    RESET_FIELD: 'Restablecer',
    RESET_FIELD_ARIA: (field: string) => `Restablecer ${field} al valor heredado`,
    COUNTER: (used: number, max: number) => `${used} de ${max} caracteres`,
    COLUMN_UP: (title: string) => `Subir la columna ${title}`,
    COLUMN_DOWN: (title: string) => `Bajar la columna ${title}`,
    COLUMN_DRAG: (title: string) => `Arrastrar la columna ${title}`,
    COLUMN_REQUIRED: 'Obligatoria',
    COLUMN_REQUIRED_DEFAULT: 'El reporte no se entiende sin ella',
    COLUMN_MOVED: (title: string, position: number, total: number) => `${title}: posición ${position} de ${total}`,
    COLUMNS_NONE_VISIBLE: 'Deja visible al menos una columna.',
    COLUMNS_EMPTY: 'Este reporte no tiene columnas configurables.',
    SIGNATURE: (n: number) => `Firma ${n}`,
    SIGNATURE_ADD: 'Agregar firma',
    SIGNATURE_REMOVE: (n: number) => `Quitar la firma ${n}`,
    SIGNATURES_MAX: 'Ya tienes el máximo de tres firmas.',
    SIGNATURES_INHERITED_EMPTY: 'No hay firmas heredadas: el reporte sale sin firmas.',
    SIGNATURES_EDIT_INHERITED: 'Editar estas firmas aquí',
    SIGNATURES_REPLACE_HINT: 'Las firmas que agregues aquí reemplazan a las heredadas.',
    SIGNATURE_NO_NAME: 'Sin nombre',
    SAVE: 'Guardar',
    SAVED: 'Personalización guardada.',
    SAVE_ERROR: 'No se pudo guardar la personalización. Revisa los datos e inténtalo de nuevo.',
    RESET_ALL: 'Restablecer todo',
    RESET_ALL_CONFIRM: (scope: string) =>
      `Se borrará la personalización de «${scope}» y volverá a heredar todos los valores. ¿Continuar?`,
    RESET_ALL_HEADER: 'Restablecer la personalización',
    RESET_ALL_DONE: 'Personalización restablecida: ahora se heredan todos los valores.',
    RESET_ALL_ERROR: 'No se pudo restablecer la personalización.',
    CONFLICT: 'Otra persona guardó cambios en este alcance mientras editabas. Recarga la versión actual: lo que escribiste se conserva y podrás guardarlo encima.',
    CONFLICT_RELOAD: 'Recargar sin perder lo escrito',
    CONFLICT_RELOADED: 'Se cargó la versión actual. Revisa tus cambios y vuelve a guardar.',
    DISCARD_HEADER: 'Cambios sin guardar',
    DISCARD_CONFIRM: 'Tienes cambios sin guardar en este alcance. Si cambias de alcance se perderán. ¿Continuar?',
    CONTINUE: 'Continuar',
    CANCEL: 'Cancelar',
    TAB_EDIT: 'Diseño',
    TAB_PREVIEW: 'Vista previa',
    TABS_LABEL: 'Diseño o vista previa',
    DISCARD: 'Descartar',
    DIRTY: (n: number) => n === 1 ? '1 cambio sin guardar' : `${n} cambios sin guardar`,
    CLEAN: 'Sin cambios por guardar',
    BAR_LABEL: 'Guardar la personalización',
    LEAVE_CONFIRM: 'Tienes cambios sin guardar en la personalización. Si sales se perderán. ¿Salir de todos modos?',
    LEAVE: 'Salir sin guardar',
    PREVIEW: 'Vista previa',
    PREVIEW_SAMPLE: 'PDF real con datos de ejemplo. No guarda nada.',
    PREVIEW_UPDATING: 'Actualizando…',
    PREVIEW_CURRENT: 'Al día',
    PREVIEW_REFRESH: 'Actualizar',
    PREVIEW_DOWNLOAD: 'Excel de prueba',
    PREVIEW_XLSX_DONE: 'Se descargó el Excel de prueba con la personalización actual.',
    PREVIEW_ERROR: 'No se pudo generar la vista previa. Revisa los datos e inténtalo de nuevo.',
    PREVIEW_FRAME: 'Vista previa del reporte en PDF',
    PREVIEW_OPEN: 'Abrir en otra pestaña',
    PREVIEW_NO_VIEWER: 'Este navegador no muestra PDF dentro de la página.',
    PREVIEW_INVALID: 'Corrige los campos marcados para actualizar la vista previa.',
    PREVIEW_WAITING: 'Preparando la vista previa…',
  },
} as const;
