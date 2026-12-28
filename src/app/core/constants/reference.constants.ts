import { ScopeType } from '@core/models';

export const SCOPE_TYPE_LABELS: Readonly<Record<ScopeType, string>> = {
  BODEGA: 'Bodega',
  ZONA: 'Zona',
  PASILLO: 'Pasillo',
  ESTANTE: 'Estante',
  NIVEL: 'Nivel',
  UBICACION: 'Ubicación',
  CONTENEDOR: 'Contenedor',
  LOTE: 'Lote',
  PRODUCTO: 'Producto',
};

export const REFERENCE_UI = {
  LOADING: 'Cargando…',
  RETRY: 'Reintentar',
  RETRY_ARIA: (what: string) => `Reintentar la carga de ${what}`,
  FAILED: (what: string) => `No se pudo cargar ${what}`,
  PRODUCT: 'el producto',
  PARTY: 'el tercero',
  BODEGA: 'la bodega',
  LOCATION: 'la ubicación',
  CONTAINER: 'el contenedor',
  DOCUMENT: 'el documento',
  PRODUCT_UNAVAILABLE: 'Producto no disponible',
  PARTY_UNAVAILABLE: 'Tercero no disponible',
  BODEGA_UNAVAILABLE: 'Bodega no disponible',
  LOCATION_UNAVAILABLE: 'Ubicación no disponible',
  CONTAINER_UNAVAILABLE: 'Contenedor no disponible',
  DOCUMENT_UNAVAILABLE: (type: string) => `${type} sin acceso al detalle`,
  PICKER_LOAD_ERROR: 'No se pudo cargar lo elegido. Vuelve a buscarlo.',
  UNIT_UNAVAILABLE: 'Unidad no disponible',
  PATH_ARIA: 'Ruta de la ubicación',
  DOCUMENT_LABELS: {
    RECEPCION: 'Recepción',
    TRANSFERENCIA: 'Transferencia',
    PICKING: 'Picking',
    AJUSTE: 'Ajuste',
    CONTEO_FISICO: 'Conteo',
    VENTA: 'Venta',
    ORDEN_COMPRA: 'Orden de compra',
    ORDEN_PRODUCCION: 'Orden de producción',
    MOVIMIENTO: 'Movimiento',
    CONVERSION: 'Conversión',
    CAMBIO_UNIDAD: 'Cambio de unidad',
  } as Readonly<Record<string, string>>,
  OPEN_DOCUMENT: (text: string) => `Abrir ${text}`,
} as const;

export const AUTHOR_UI = {
  REGISTERED_BY: 'Registrado por',
  DONE_BY: 'Hecho por',
  NONE: 'Sin registro de autor',
  EMPTY: '—',
  UNAVAILABLE: 'Usuario no disponible',
  LOADING: 'Cargando el nombre del usuario',
  YOU: '(tú)',
} as const;
