import type { PrintFormat } from '@core/models/impresion.model';

export const PRINT_FORMAT_LABELS: Record<PrintFormat, string> = {
  TICKET_58MM: 'Ticket 58 mm',
  TICKET_80MM: 'Ticket 80 mm',
  MEDIA_CARTA: 'Media carta',
  CARTA: 'Carta',
};

export const PRINT_FORMAT_OPTIONS = (Object.keys(PRINT_FORMAT_LABELS) as PrintFormat[])
  .map(value => ({ value, label: PRINT_FORMAT_LABELS[value] }));

export const PREVIEW_UI = {
  FORMAT: 'Papel',
  AUTOMATIC_FORMAT: 'Según el punto de venta',
  COPIES: 'Copias',
  PRINT: 'Imprimir',
  OPEN: 'Abrir PDF',
  LOADING: 'Generando la vista previa',
  EMPTY: 'Todavía no hay nada que mostrar.',
  ERROR: 'No se pudo generar la vista previa. Inténtalo de nuevo.',
  RETRY: 'Reintentar',
  FRAME_TITLE: 'Vista previa del documento',
  SCALE_HINT: 'En el diálogo de impresión deja la escala en 100 % y sin márgenes para respetar el ancho del papel.',
  DIALOG_TITLE: 'Imprimir documento',
  CONFIG_ERROR: 'No se pudo consultar cómo imprimir este documento.',
  CLOSE: 'Cerrar',
} as const;

export const DOCUMENTS_UI = {
  TITLE: 'Documentos e impresión',
  SUBTITLE: 'Cómo se ven e imprimen facturas y tickets. Lo que exige Hacienda no se puede quitar.',
  TAB_DESIGN: 'Diseño del documento',
  TAB_PRINT: 'Impresión por punto de venta',
  LOAD_ERROR: 'No se pudo cargar la configuración de documentos.',
  RETRY: 'Reintentar',
  SAVE: 'Guardar',
  REMOVE: 'Quitar y heredar',
  SAVED: 'Cambios guardados',
  REMOVED: 'Se quitaron los ajustes; ahora se heredan',
  SAVE_ERROR: 'No se pudo guardar. Revisa los datos.',
  CONFLICT: 'Otra persona cambió esta configuración. Recarga la página y vuelve a intentarlo.',
  PREVIEW: 'Vista previa en vivo',
  SAMPLE_TYPE: 'Documento de muestra',
  SCOPE: 'Aplica a',
  SCOPE_COMPANY: 'Toda la empresa',
  SCOPE_BRANCH: 'Establecimiento',
  SCOPE_POINT: 'Punto de venta',
  SCOPE_HINT: 'Lo que dejes en «Heredar» toma el valor del nivel superior.',
  NO_POINTS: 'Registra el establecimiento y el punto de venta del emisor para personalizarlos.',
  GENERAL: 'General (todos los tipos)',
  INHERIT: 'Heredar',
  YES: 'Sí',
  NO: 'No',
  SECTIONS: {
    PAPER: 'Papel y apariencia',
    CONTENT: 'Qué se muestra',
    TEXTS: 'Mensajes',
    FORMATS: 'Formatos',
    PRINTING: 'Impresión',
  },
  FIELDS: {
    TYPE: 'Tipo de documento',
    FORMAT: 'Papel',
    EMAIL_FORMAT: 'Papel del PDF del correo',
    COLOR: 'Color de acento',
    COLOR_HINT: 'Vacío usa el color de la marca. Formato #RRGGBB.',
    FONT: 'Tipografía',
    CODE: 'Código del producto',
    LOT: 'Lote y vencimiento',
    NOTES: 'Observaciones',
    PAYMENT: 'Condiciones de pago',
    BANK: 'Datos bancarios',
    SIGNATURES: 'Entregado y recibido',
    BANK_TEXT: 'Texto de los datos bancarios',
    HEADER: 'Mensaje de encabezado',
    FOOTER: 'Mensaje de pie',
    FOOTER_HINT: 'Vacío usa el pie de la marca.',
    THANKS: 'Agradecimiento',
    RETURNS: 'Política de devoluciones',
    LOGO: 'Logo',
    QR: 'Código QR (obligatorio por Hacienda)',
    TRADE_NAME: 'Nombre comercial destacado',
    BREAKDOWN: 'Líneas del resumen en cero',
    COPIES: 'Copias',
    AUTO_PRINT: 'Imprimir al facturar',
  },
} as const;

export const FONT_OPTIONS = [
  { value: 'HELVETICA', label: 'Helvetica' },
  { value: 'TIMES', label: 'Times' },
  { value: 'COURIER', label: 'Courier' },
] as const;
