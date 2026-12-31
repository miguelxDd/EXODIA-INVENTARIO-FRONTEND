import { environment } from '@env/environment';

export const API = {
  ACCESS: `${environment.accessUrl}/api/v1/accesos`,
  BASE_URL: environment.apiUrl,
  TIMEOUT: 30_000,

  BODEGAS: '/api/v1/bodegas',
  BODEGAS_OPCIONES: '/api/v1/inventario/bodegas/opciones',
  UBICACIONES: '/api/v1/ubicaciones',
  UNIDADES: '/api/v1/unidades',
  UNIDADES_ESTANDAR: '/api/v1/unidades-estandar',
  EQUIVALENCIAS_UNIDAD: '/api/v1/equivalencias-unidad',
  CONVERSIONES_UNIDAD: '/api/v1/conversiones-unidad',
  LOTES: '/api/v1/lotes',

  STOCK: '/api/v1/inventario/stock',
  KARDEX: '/api/v1/inventario/kardex',

  RECEPCIONES: '/api/v1/recepciones',
  TRANSFERENCIAS: '/api/v1/transferencias',
  AJUSTES: '/api/v1/ajustes',
  MOTIVOS_AJUSTE: '/api/v1/motivos-ajuste',
  REGISTRO_CONTROL_DOCUMENTOS: '/api/v1/registro-control/documentos',
  PICKING: '/api/v1/picking',
  CONTEOS: '/api/v1/conteos',
  MOVIMIENTOS: '/api/v1/movimientos/contenedores',
  MOVIMIENTOS_BLOQUE: '/api/v1/movimientos/lotes',

  CONCILIACION: '/api/v1/conciliacion',
  RESERVAS: '/api/v1/reservas',
  CONFIG_ALMACEN: '/api/v1/config-almacen',
  MERMAS: '/api/v1/mermas',
  CONFIG_MERMA: '/api/v1/config-merma',
  CONFIG_EMPRESA: '/api/v1/configuracion-empresa',
  CONFIG_PRODUCTO: '/api/v1/configuracion-producto',
  MAXIMOS_MINIMOS: '/api/v1/maximos-minimos',
  CONVERSION_INVENTARIO: '/api/v1/inventario/conversiones',
  ETIQUETAS: '/api/v1/etiquetas',
  REPORTES: '/api/v1/reportes',
  VENTAS_AJUSTE: '/api/v1/ventas-ajustes',
  LECTURAS: '/api/v1/lecturas',
  EXISTENCIAS: '/api/v1/existencias',
  ESTRUCTURA: '/api/v1/estructura',

  EMPRESAS: '/api/v1/configuracion/empresas',
  BRANDING: '/api/v1/configuracion/branding',
  APPEARANCE: '/api/v1/configuracion/apariencia',
  SUCURSALES: '/api/v1/configuracion/sucursales',
  PUNTOS_VENTA: '/api/v1/configuracion/puntos-venta',
  CONFIG_HISTORIAL: '/api/v1/configuracion/historial',
  CONFIG_REGIONAL: '/api/v1/configuracion/regional',
  PLATAFORMA_EMPRESAS: '/api/v1/configuracion/plataforma/empresas',

  PRODUCTOS: '/api/v1/productos',
  CAMBIOS_UNIDAD: '/api/v1/cambios-unidad',
  CAMBIOS_UNIDAD_INVENTARIO: '/api/v1/inventario/cambios-unidad',
  TERCEROS: '/api/v1/terceros',
  UBICACIONES_MH: '/api/v1/ubicaciones-mh',
  PAISES_MH: '/api/v1/paises-mh',
  UNIDADES_MH: '/api/v1/unidades-mh',

  ORDENES_COMPRA: '/api/v1/ordenes-compra',
  SOLICITUDES_COMPRA: '/api/v1/solicitudes-compra',
  COTIZACIONES: '/api/v1/cotizaciones',
  PRECIOS_COMPRA: '/api/v1/precios',
  POLITICA_COMPRAS: '/api/v1/politica-compras',
  FACTURAS_PROVEEDOR: '/api/v1/facturas-proveedor',
  DEVOLUCIONES_PROVEEDOR: '/api/v1/devoluciones-proveedor',
  // Misma ruta en Inventario: el proxy la separa de la de Compras.
  DESPACHO_DEVOLUCIONES: '/api/v1/inventario/devoluciones-proveedor',

  CONTABILIDAD: '/api/v1',
  TRIBUTACION: '/api/v1/tributacion',
  ACTIVOS: '/api/v1',

  CUENTAS_POR_COBRAR: '/api/v1/cuentas-por-cobrar',
  COBROS: '/api/v1/cobros',
  NOTAS_CREDITO_CLIENTE: '/api/v1/notas-credito-cliente',
  TESORERIA: '/api/v1/tesoreria',
  CUENTAS_POR_PAGAR: '/api/v1/cuentas-por-pagar',
  PAGOS_PROVEEDOR: '/api/v1/pagos-proveedor',
  LOTES_PAGO: '/api/v1/lotes-pago',
  NOTAS_CREDITO_PROVEEDOR: '/api/v1/notas-credito',

  VENTAS: '/api/v1/ventas',

  REF_CUENTAS_CONTABLES: '/api/v1/cuentas',
  REF_LIBROS: '/api/v1/libros',
  REF_CENTROS_COSTO: '/api/v1/centros-costo',
  REF_PROYECTOS: '/api/v1/proyectos',
  REF_MAYOR: '/api/v1/consultas/mayor',

  PRESUPUESTOS: '/api/v1/presupuestos',
  PRESUPUESTO_POLITICA: '/api/v1/politica',
  PRESUPUESTO_DISPONIBLE: '/api/v1/disponible',
  PRESUPUESTO_COMPROMISOS: '/api/v1/compromisos',

  COSTOS_DESTINO: '/api/v1/costos-destino',
  RENTABILIDAD: '/api/v1/rentabilidad',
  DESVIACIONES_COSTO: '/api/v1/desviaciones',
  COSTOS_ESTANDAR: '/api/v1/costos-estandar',

  PLANIFICACION: '/api/v1/planificacion',
  CONSOLIDACION: '/api/v1/consolidacion',

  IMPORTACIONES: '/api/v1/importaciones',

  NOTIFICACIONES: '/api/v1/notificaciones',

  REPORTES_TRABAJOS: '/api/v1/reportes/trabajos',
  REPORTES_PLANTILLAS: '/api/v1/reportes/plantillas',

  DTE: '/api/v1/dte',
  DOCUMENT_TEMPLATES: '/api/v1/plantillas-documento',
  EMISORES: '/api/v1/emisores',
  RECEPTORES: '/api/v1/receptores',
  CONTINGENCIA: '/api/v1/contingencia',
} as const;
