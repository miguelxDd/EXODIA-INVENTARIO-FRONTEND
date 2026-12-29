import type { CatalogoPagina } from './catalogo.model';

export type EstadoOrdenCompra = 'BORRADOR' | 'PENDIENTE_APROBACION' | 'APROBADA' | 'PARCIAL' | 'RECIBIDA' | 'CANCELADA' | 'CERRADA';

export type ComprasPagina<T> = CatalogoPagina<T>;

// Names the server could not read come as null.
export interface SucursalOrden {
  id: number;
  nombre: string | null;
  codigo: string | null;
}

export interface BodegaDestino {
  id: number;
  codigo: string | null;
  nombre: string | null;
}

export interface OrdenCompraResumen {
  id: number;
  numero: string;
  proveedorId: number;
  sucursal?: SucursalOrden | null;
  bodegaDestinoId: number | null;
  bodegaDestino?: BodegaDestino | null;
  fechaEmision: string;
  fechaEntregaEsperada: string | null;
  estado: EstadoOrdenCompra;
  total: number;
  saldoPendiente: number;
  version: number;
}

export interface LineaOrdenCompra {
  id: number;
  productoId: number;
  unidadId?: number | null;
  presentacionId?: number | null;
  unidadNombre?: string | null;
  factor?: number;
  unidadBaseId?: number;
  cantidad: number;
  cantidadBase?: number;
  precioUnitario: number;
  precioBase?: number;
  cantidadRecibida: number;
  recibidaBase?: number;
  saldo: number;
  // Pending in the base unit: what a reception declares.
  saldoBase?: number;
  descuento?: number;
  peso?: number | null;
  gravado?: boolean | null;
  neto?: number;
  descuentoGlobal?: number;
  cargos?: number;
  iva?: number;
  costoTotal?: number;
  costoUnitario?: number;
}

export type TipoCargo = 'FLETE' | 'SEGURO' | 'ARANCEL' | 'OTRO' | 'DESCUENTO';

export type BaseProrrateo = 'VALOR' | 'CANTIDAD' | 'PESO';

export interface CargoOrden {
  tipo: TipoCargo;
  monto: number;
  base: BaseProrrateo;
  capitalizable: boolean;
  delProveedor: boolean;
  gravado: boolean;
  descripcion?: string | null;
}

export interface TotalesOrden {
  subtotal: number;
  descuentos: number;
  cargosProveedor: number;
  cargosTerceros: number;
  total: number;
  iva: number;
  totalConIva: number;
  costoTotal: number;
}

/** How the server splits an order into the cost of each line. */
export interface CalculoOrden extends TotalesOrden {
  lineas: {
    productoId: number;
    neto?: number;
    descuentoGlobal?: number;
    cargos?: number;
    iva?: number;
    costoTotal?: number;
    costoUnitario?: number;
  }[];
}

export interface OrdenCompra extends OrdenCompraResumen {
  observaciones: string | null;
  creadoEn: string;
  creadoPor: number;
  modificadoEn: string | null;
  modificadoPor: number | null;
  lineas: LineaOrdenCompra[];
  motivoCierre?: string | null;
  cerradaEn?: string | null;
  preciosIncluyenIva?: boolean;
  ivaAcreditable?: boolean;
  cargos?: CargoOrden[];
  aprobaciones?: AprobacionOrden[];
  requiereEnvio?: boolean;
  impedimentoFirma?: string | null;
  subtotal?: number;
  descuentos?: number;
  cargosProveedor?: number;
  cargosTerceros?: number;
  iva?: number;
  totalConIva?: number;
  costoTotal?: number;
}

export interface LineaOrdenCompraRequest {
  productoId: number;
  unidadId?: number;
  presentacionId?: number;
  cantidad: number;
  precioUnitario: number;
  descuento?: number;
  peso?: number;
}

export interface OrdenCompraRequest {
  preciosIncluyenIva?: boolean;
  ivaAcreditable?: boolean;
  cargos?: CargoOrden[];
  proveedorId: number;
  // Omitted: the order keeps its branch, or takes the head office when new.
  sucursalId?: number;
  bodegaDestinoId: number | null;
  fechaEmision: string;
  fechaEntregaEsperada: string | null;
  observaciones: string | null;
  lineas: LineaOrdenCompraRequest[];
}

export interface LineaRecepcionOrdenRequest {
  productoId: number;
  cantidad: number;
}

export type EstadoRecepcionOrden = 'POR_CONFIRMAR' | 'CONFIRMADA' | 'ANULADA';

/** A receipt Compras noted when Inventario asked for it. */
export interface RecepcionOrden {
  id: number;
  ordenId: number;
  estado: EstadoRecepcionOrden;
  estadoOrden: EstadoOrdenCompra;
  creadoEn: string;
  creadoPor: number;
  lineas: LineaRecepcionOrdenRequest[];
}

export interface OrdenesCompraFiltros {
  estado?: EstadoOrdenCompra | null;
  proveedorId?: number | null;
  sucursalId?: number | null;
  pagina?: number;
  tamano?: number;
}

export interface AprobacionOrden {
  nivel: number;
  nombre: string;
  montoDesde: number;
  responsables: number[];
  decision: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA';
  usuarioId: number | null;
  comentario: string | null;
  decididaEn: string | null;
  vigente: boolean;
}

export interface NivelAprobacion {
  nivel?: number;
  nombre: string;
  montoDesde: number;
  sucursalId?: number | null;
  responsables: number[];
}

export interface Aprobador {
  usuarioId: number;
  nombre: string;
}

export interface OrdenPorAprobar {
  id: number;
  numero: string;
  proveedorId: number;
  fechaEmision: string;
  total: number;
  creadoPor: number;
  nivel: number;
  nivelNombre: string;
  niveles: number;
  sucursal?: SucursalOrden | null;
}

export type EstadoFactura = 'REGISTRADA' | 'CONCILIADA' | 'EN_ESPERA_RECEPCION' | 'CON_DIFERENCIAS' | 'ACEPTADA' | 'RECHAZADA'
  | 'ANULADA';
export type EstadoSincronizacion = 'PENDIENTE' | 'APLICADA' | 'FALLIDA' | 'CANCELADA';
export type TipoLineaFactura = 'PRODUCTO' | 'CARGO' | 'DESCUENTO';

export interface LineaFacturaRequest {
  tipo: TipoLineaFactura;
  lineaOrdenId?: number;
  descripcion?: string;
  codigoProveedor?: string;
  cantidad?: number;
  precioUnitario?: number;
  descuento?: number;
  importe?: number;
}

export interface FacturaRequest {
  ordenId: number;
  tipo?: string;
  numeroDocumento?: string;
  fechaEmision?: string;
  diasCredito?: number;
  iva?: number;
  percepcion?: number;
  retencionIva?: number;
  retencionRenta?: number;
  total?: number;
  dte?: string;
  lineas: LineaFacturaRequest[];
}

export interface DteLeido {
  tipo: string;
  numeroControl: string | null;
  fechaEmision: string;
  emisorNit: string | null;
  emisorNombre: string | null;
  iva: number;
  percepcion: number;
  retencionIva: number;
  retencionRenta: number;
  total: number;
  lineas: {
    tipo: TipoLineaFactura;
    codigo: string | null;
    descripcion: string | null;
    cantidad: number | null;
    precioUnitario: number | null;
    descuento: number;
    importe: number;
  }[];
}

export interface FacturaResumen {
  id: number;
  numero: string;
  ordenId: number;
  ordenNumero: string;
  proveedorId: number;
  tipo: string;
  numeroDocumento: string;
  fechaEmision: string;
  total: number;
  estado: EstadoFactura;
  sincronizacion?: EstadoSincronizacion | null;
  cuentaPorPagar?: EstadoSincronizacion | null;
}

export interface Tolerancias {
  precioPorcentaje: number;
  precioMonto: number;
  redondeo: number;
  cargos: number;
  version: number;
}

export interface AjusteCostoFactura {
  estado: EstadoSincronizacion | null;
  error: string | null;
  lineas: {
    lineaOrdenId: number;
    productoId: number;
    facturado: number;
    esperado: number;
    capitalizado: number;
    variacion: number;
    pendiente: number;
  }[];
}

export interface Factura extends Omit<FacturaResumen, 'cuentaPorPagar'> {
  codigoGeneracion: string | null;
  diasCredito: number;
  subtotal: number;
  iva: number;
  percepcion: number;
  retencionIva: number;
  retencionRenta: number;
  motivoAnulacion: string | null;
  motivoResolucion: string | null;
  resueltoPor: number | null;
  ajusteCosto: AjusteCostoFactura | null;
  cuentaPorPagar?: { estado: EstadoSincronizacion; error?: string | null } | null;
  creadoPor: number;
  version: number;
  reglas: {
    regla: string;
    lineaOrdenId: number | null;
    esperado: number | null;
    facturado: number | null;
    resultado: 'CUMPLE' | 'ESPERA' | 'DIFERENCIA';
  }[];
  comparacion: {
    lineaOrdenId: number;
    productoId: number;
    unidadNombre: string | null;
    pedido: number;
    recibido: number;
    facturadoAntes: number;
    facturado: number;
    precioOrden: number;
    precioFactura: number | null;
    importeFactura: number;
  }[];
}
