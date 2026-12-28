export const DOCUMENT_FILTERS_UI = {
  ARIA: 'Filtros de la lista',
  STATE: 'Estado',
  WAREHOUSE: 'Bodega',
  ORIGIN: 'Bodega de origen',
  DESTINATION: 'Bodega de destino',
  FROM: 'Desde',
  TO: 'Hasta',
  NUMBER: 'Número de documento',
  SEARCH: 'Buscar',
  CLEAR: 'Quitar filtros',
  DATE_ORDER: 'La fecha «Desde» no puede ser posterior a «Hasta».',
  EMPTY: 'Ningún documento cumple estos filtros. Quítalos o cámbialos.',
} as const;

export const SALE_ISSUE_UI = {
  TITLE: 'De dónde salió',
  LOADING: 'Consultando la salida en Inventario…',
  ERROR: 'No se pudo consultar la salida en Inventario. Reintenta.',
  EMPTY: 'Inventario no registra salidas de esta venta.',
  LOT: 'Lote',
  EXPIRES: 'Vence',
} as const;
