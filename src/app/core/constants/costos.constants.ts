import type { AgrupacionRentabilidad, BaseReparto, EstadoCostoDestino, TipoCosto } from '@core/models/costos.model';

export const TIPO_COSTO: Readonly<Record<TipoCosto, string>> = {
  FLETE: 'Flete', SEGURO: 'Seguro', ARANCEL: 'Arancel', OTRO: 'Otro',
};

export const BASE_REPARTO: Readonly<Record<BaseReparto, string>> = { VALOR: 'Por valor', CANTIDAD: 'Por cantidad' };

export const COSTO_ESTADO: Readonly<Record<EstadoCostoDestino, string>> = {
  BORRADOR: 'Registrado', APLICANDO: 'Aplicando', APLICADO: 'Aplicado', REVIRTIENDO: 'Revirtiendo',
  REVERTIDO: 'Revertido', ANULADO: 'Anulado',
};

export const COSTO_SEVERITY = {
  BORRADOR: 'secondary', APLICANDO: 'warn', APLICADO: 'success', REVIRTIENDO: 'warn', REVERTIDO: 'info', ANULADO: 'danger',
} as const;

export const AGRUPACION: Readonly<Record<AgrupacionRentabilidad, string>> = {
  PRODUCTO: 'Producto', CLIENTE: 'Cliente', VENDEDOR: 'Vendedor', SUCURSAL: 'Sucursal', VENTA: 'Venta',
};

export const COSTOS_UI = {
  TITLE: 'Costos en destino',
  SUBTITLE: 'Fletes, seguros y aranceles repartidos entre lo recibido de una o varias órdenes. Lo aplica otra persona.',
  SUBTITLE_EXEMPT: 'Fletes, seguros y aranceles repartidos entre lo recibido de una o varias órdenes.',
  NEW: 'Registrar costo',
  TYPE: 'Tipo',
  NUMBER: 'Número de documento',
  DATE: 'Fecha',
  SUPPLIER: 'Proveedor',
  AMOUNT: 'Importe (USD)',
  BASE: 'Reparto',
  BASE_CONFIGURED: (base: string) => `Según la configuración (${base.toLowerCase()})`,
  BASE_DEFAULT: 'Según la configuración',
  PRORATION: {
    LINK: 'Prorrateo',
    TITLE: 'Prorrateo del costo en destino',
    SUBTITLE: 'Cómo se reparte cada costo entre lo recibido. Vale para los costos que se registren desde ahora.',
    GENERAL: 'Base general',
    GENERAL_HINT: 'Se usa en los tipos que no tengan una base propia.',
    BY_TYPE: 'Base propia por tipo',
    USE_GENERAL: 'Usar la base general',
    SAVE: 'Guardar configuración',
    SAVED: 'La configuración quedó guardada.',
    LOAD_ERROR: 'No se pudo cargar la configuración del prorrateo.',
    READ_ONLY: 'Puedes consultar la configuración; para cambiarla necesitas permiso.',
  },
  STATE: 'Estado',
  FROM_PURCHASING: 'De Compras',
  ESTIMATED: 'Estimado',
  READ_ONLY_NOTE: (reference: string) =>
    `Lo generó Compras al liquidar la factura ${reference} y solo se consulta aquí. Para deshacerlo, anula esa factura.`,
  CAPITALIZED: 'Capitalizado',
  VARIANCE: 'Variación',
  ORDERS: 'Órdenes de compra recibidas',
  ORDERS_HINT: 'Elige las órdenes entre las que se reparte. Solo aparecen las que ya tienen algo recibido.',
  ORDERS_ERROR: 'No se pudieron cargar las órdenes de compra.',
  ORDER: 'Orden',
  PRODUCT: 'Producto',
  QUANTITY: 'Cantidad',
  VALUE: 'Valor recibido',
  SHARE: 'Le toca',
  REPARTO_TITLE: 'Reparto',
  EMPTY: 'Todavía no hay costos en destino.',
  LOAD_ERROR: 'No se pudieron cargar los costos en destino.',
  ACTION_ERROR: 'No se pudo completar la acción.',
  SAVE: 'Registrar',
  BACK: 'Volver',
  DETAIL: (number: string) => `Costo en destino ${number}`,
  APPLY: 'Aplicar',
  APPLY_RETRY: 'Reintentar aplicación',
  APPLY_CONFIRM: 'Se ajustará el costo de lo recibido en Inventario. Quien registró el documento no puede aplicarlo.',
  APPLY_CONFIRM_EXEMPT: 'Se ajustará el costo de lo recibido en Inventario.',
  REVERT: 'Revertir',
  REVERT_RETRY: 'Reintentar reversión',
  REVERT_HELP: 'El motivo queda registrado. Lo que ya salió de bodega queda como variación.',
  VOID: 'Anular',
  VOID_CONFIRM: 'El documento queda anulado y no podrá aplicarse.',
  CONFIRM: 'Confirmar',
  CANCEL: 'Cancelar',
  APPLIED: 'Costo aplicado.',
  REVERTED: 'Aplicación revertida.',
  VOIDED: 'Documento anulado.',
  PENDING_NOTE: 'La operación con Inventario no terminó. Reintentar es seguro: no duplica ajustes.',
  MARGINS: {
    TITLE: 'Rentabilidad',
    SUBTITLE: 'Ingreso sin IVA, costo de lo vendido y margen. Muestra lo último sincronizado.',
    FROM: 'Desde', TO: 'Hasta', GROUP: 'Agrupar por', BRANCH: 'Sucursal', ALL_BRANCHES: 'Todas',
    QUERY: 'Consultar', SYNC: 'Sincronizar ventas',
    SYNC_HELP: 'Copia las ventas facturadas del rango con su costo. Hasta 92 días.',
    SYNCED: (ventas: number, sinCosto: number, retiradas: number) =>
      `${ventas} ventas sincronizadas, ${sinCosto} sin costo, ${retiradas} retiradas.`,
    INCOME: 'Ingreso', COST: 'Costo', MARGIN: 'Margen', PERCENT: 'Margen %', NO_COST: 'Ingreso sin costo',
    NO_COST_HINT: 'Ventas cuyo costo aún no está en Inventario: no entran en el margen.',
    NAME: 'Nombre', UNNAMED: 'Sin nombre', EMPTY: 'No hay ventas sincronizadas en ese rango. Sincronízalas primero.',
    RANGE_ORDER: 'La fecha final no puede ser anterior a la inicial.',
    RANGE_LENGTH: 'El rango abarca como máximo 92 días.',
    REQUIRED_DATES: 'Elige la fecha inicial y la final.',
  },
  VARIANCES: {
    TITLE: 'Desviaciones y costo estándar',
    SUBTITLE: 'Costo real de lo vendido contra el estándar vigente al final del rango. Positiva significa que costó más.',
    STANDARD: 'Fijar costo estándar', STANDARD_HELP: 'Por unidad base del producto, desde la fecha que indiques.',
    PRODUCT: 'Producto', FROM_DATE: 'Vigente desde', COST: 'Costo estándar (USD)', SAVE: 'Guardar estándar',
    SAVED: 'Costo estándar guardado.',
    REAL: 'Costo real', STD: 'Estándar', DEVIATION: 'Desviación',
    EMPTY: 'No hay ventas con costo estándar en ese rango.',
  },
} as const;
