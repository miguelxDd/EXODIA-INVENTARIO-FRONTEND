export const INVENTORY_SETTINGS_UI = {
  TITLE: 'Configuración de Inventario',
  SUBTITLE: 'Reglas de Inventario de toda la empresa. Se aplican desde la siguiente operación.',
  TABS_ARIA: 'Grupos de ajustes',
  TABS: { EXITS: 'Salidas y traslados', EXPIRY: 'Vencimientos', CODES: 'Recepción y códigos', APPROVAL: 'Aprobación de ajustes' },
  LOADING: 'Cargando la configuración',
  LOAD_ERROR: 'No se pudo cargar la configuración. Reintenta en unos segundos.',
  RETRY: 'Reintentar',
  SAVE: 'Guardar cambios',
  COST_METHOD: {
    LABEL: 'Método de costo',
    VALUE: 'Promedio ponderado',
    HELP: 'Es el único método disponible: cada entrada recalcula el costo promedio del producto.',
  },
  DISCARD: 'Descartar',
  SAVED: 'Configuración guardada.',
  SAVE_ERROR: 'No se pudo guardar. Revisa los valores e inténtalo de nuevo.',
  UNCHANGED: 'No hay cambios por guardar.',
  INVALID: 'Revisa los campos marcados en las pestañas antes de guardar.',
  PENDING: 'Hay cambios sin guardar.',
  LAST_CHANGE: 'Último cambio:',

  APPROVAL: {
    HEADING: 'Qué ajustes necesitan aprobación',
    HELP: 'Un ajuste que espera aprobación no mueve stock ni cambia precios hasta que lo apruebe otra persona con permiso. Aplica a los ajustes manuales; los conteos y las salidas por venta no pasan por aquí.',
    HELP_EXEMPT: 'Un ajuste que espera aprobación no mueve stock ni cambia precios hasta que lo apruebe alguien con permiso. Aplica a los ajustes manuales; los conteos y las salidas por venta no pasan por aquí.',
    OPTIONS: [
      { value: 'NUNCA', label: 'Nunca', help: 'Los ajustes se aplican en cuanto se guardan.' },
      { value: 'SIEMPRE', label: 'Siempre', help: 'Todos los ajustes quedan pendientes.' },
      { value: 'SOBRE_UMBRAL', label: 'Solo sobre un umbral', help: 'Quedan pendientes los que superen alguno de los límites de abajo. Igualar el límite no lo supera.' },
    ],
    UNITS: {
      LABEL: 'Umbral en unidades',
      HELP: 'Suma de las diferencias de todas las líneas, sin signo, en la unidad base de cada producto. Un cambio de solo precio no cuenta.',
    },
    VALUE: {
      LABEL: 'Umbral en valor',
      HELP: 'Esas diferencias valoradas al costo promedio, más el cambio de precio por la existencia, sin signo.',
    },
    REQUIRED: 'Indica al menos uno de los dos umbrales.',
  },

  POLICY: {
    HEADING: 'Política de salida',
    HELP: 'Decide qué contenedor sale primero al vender, hacer picking, trasladar por producto y repartir merma.',
    OPTIONS: [
      { value: 'FEFO', label: 'FEFO: primero lo que vence antes', help: 'Recomendada si manejas productos con vencimiento.' },
      { value: 'FIFO', label: 'FIFO: primero lo que entró antes', help: 'Sale la mercadería más antigua, venza cuando venza.' },
    ],
    MANUAL_ACTIVE: 'La empresa tiene la política manual: los despachos de Ventas fallan. Elige FEFO o FIFO y guarda.',
  },
  SELL_EXPIRED: {
    LABEL: 'Vender lotes vencidos',
    HELP: 'Si está activado, la selección automática y las ventas pueden tomar lotes ya vencidos.',
  },
  RESERVE_TRANSFERS: {
    LABEL: 'Apartar stock al confirmar un traslado',
    HELP: 'Lo apartado no se puede vender ni mover hasta despachar o cancelar el traslado.',
  },
  RESERVATION_HOURS: {
    LABEL: 'Horas hasta que vence una reserva',
    HELP: 'Se usa en las reservas que se crean sin fecha de vencimiento propia.',
  },
  ALERT_DAYS: {
    LABEL: 'Días de alerta de vencimiento',
    HELP: 'Un lote está «por vencer» cuando vence dentro de estos días: afecta los avisos, las existencias y la trazabilidad.',
  },
  CRITICAL_DAYS: {
    LABEL: 'Días de alerta crítica',
    HELP: 'Dentro de estos días el semáforo pasa a crítico. No puede superar los días de alerta.',
    OVER: 'No puede superar los días de alerta de vencimiento.',
  },
  REUSE_CODES: {
    LABEL: 'Recibir sobre un código existente',
    HELP: 'Permite volver a recibir mercadería sobre un código de barras ya registrado.',
  },
  PREFIX: {
    LABEL: 'Prefijo de los códigos de contenedor',
    HELP: 'Entre 1 y 20 letras o números. Cambiarlo no altera las etiquetas ya impresas; los códigos nuevos empiezan con él.',
    PATTERN: 'Usa solo letras, números y guiones, sin espacios.',
  },
  PADDING: {
    LABEL: 'Dígitos del número correlativo',
    HELP: 'Cuántos dígitos se rellenan con ceros después del prefijo (de 1 a 18).',
  },
  PREVIEW: (code: string) => `Los códigos se verán así: ${code}`,
  LABEL_SETTINGS: 'Los QR de las etiquetas y el prefijo GS1 están en',
  LABEL_SETTINGS_LINK: 'Etiquetas y códigos',
} as const;
