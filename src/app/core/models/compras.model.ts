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

export type TipoLineaOrden = 'BIEN' | 'SERVICIO' | 'GASTO' | 'ACTIVO_FIJO';

export interface LineaOrdenCompra {
  id: number;
  tipoLinea?: TipoLineaOrden;
  // Null on services, expenses and assets that are not a product.
  productoId: number | null;
  // Free text of a line without product; its unit comes in unidadNombre.
  descripcion?: string | null;
  categoriaActivo?: string | null;
  cuentaContable?: string | null;
  centroCostoId?: number | null;
  pendienteRegularizacion?: boolean;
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
    productoId: number | null;
    tipoLinea?: TipoLineaOrden;
    descripcion?: string | null;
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
  motivoCancelacion?: string | null;
  canceladaEn?: string | null;
  canceladaPor?: number | null;
  preciosIncluyenIva?: boolean;
  ivaAcreditable?: boolean;
  cargos?: CargoOrden[];
  aprobaciones?: AprobacionOrden[];
  requiereEnvio?: boolean;
  impedimentoFirma?: string | null;
  solicitudes?: { id: number; numero: string }[];
  cotizacion?: { id: number; numero: string } | null;
  subtotal?: number;
  descuentos?: number;
  cargosProveedor?: number;
  cargosTerceros?: number;
  iva?: number;
  totalConIva?: number;
  costoTotal?: number;
}

export interface LineaOrdenCompraRequest {
  // The line being edited: an order may repeat a product.
  id?: number;
  tipoLinea?: TipoLineaOrden;
  productoId?: number;
  descripcion?: string;
  unidad?: string;
  gravado?: boolean;
  categoriaActivo?: string;
  cuentaContable?: string;
  centroCostoId?: number;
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
  versionOrden?: number | null;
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
  version: number;
}

export type AccionHistorialOrden = 'CREADA' | 'EDITADA' | 'ENVIADA' | 'FIRMADA' | 'APROBADA' | 'RECHAZADA' | 'CANCELADA'
  | 'CERRADA';

export interface HistorialOrden {
  id: number;
  accion: AccionHistorialOrden;
  usuarioId: number;
  estado: EstadoOrdenCompra;
  versionDocumento: number;
  detalle: string | null;
  registradoEn: string;
}

export interface SegregacionCompras {
  solicitanteNoAdjudica: boolean;
  cotizadorNoAdjudica: boolean;
  cotizadorNoAprueba: boolean;
  aprobadorSolicitudNoAprueba: boolean;
  version: number;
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
  cargoId?: number;
  estimado?: number;
}

export type ClaseFactura = 'MERCADERIA' | 'GASTO';

/** A charge of a third party estimated in the order and what is still to be invoiced. */
export interface CargoTercero {
  cargoId: number;
  tipo: TipoCargo;
  descripcion: string | null;
  estimado: number;
  cubierto: number;
  pendiente: number;
}

export interface LiquidacionCargo {
  /** null while the order still admits receipts. */
  estado: EstadoSincronizacion | null;
  error: string | null;
  estimadoReconocido: number | null;
  real: number | null;
  diferencia: number | null;
  variacion: number | null;
}

export interface FacturaRequest {
  ordenId: number;
  proveedorId?: number;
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
  ambiente?: string | null;
  receptorDocumento?: string | null;
  receptorNrc?: string | null;
  receptorNombre?: string | null;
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
  clase?: ClaseFactura;
  estadoFiscal?: EstadoFiscal;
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
  /** Set when one supplier document was split between several orders. */
  grupoId?: number | null;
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
  liquidacion?: LiquidacionCargo | null;
  observacionFiscal?: string | null;
  ambiente?: string | null;
  receptorDocumento?: string | null;
  receptorNrc?: string | null;
  cantidadAutorizada?: boolean;
  verificaciones?: VerificacionFiscal[];
  emisionesDte?: EmisionDte[];
  lineas: {
    id: number;
    tipo: TipoLineaFactura;
    lineaOrdenId?: number | null;
    descripcion: string | null;
    importe: number;
    cargoId: number | null;
    estimado: number | null;
  }[];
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

export type EstadoDevolucion = 'BORRADOR' | 'APROBADA' | 'DESPACHADA' | 'ACREDITADA' | 'CERRADA_SIN_CREDITO' | 'ANULADA';

export interface DevolucionResumen {
  id: number;
  numero: string;
  ordenId: number;
  ordenNumero: string;
  proveedorId: number;
  bodegaId: number;
  estado: EstadoDevolucion;
  porConfirmar: boolean;
  creditoEsperado?: number | null;
  creadoEn: string;
}

export interface NotaCreditoProveedor {
  id: number;
  numero: string;
  numeroDocumento: string;
  fechaEmision: string;
  subtotal: number;
  iva: number;
  total: number;
  variacion: number;
  envio?: EstadoSincronizacion | null;
  errorEnvio?: string | null;
}

export interface Devolucion extends DevolucionResumen {
  recepcionId: number;
  motivo: string;
  esperaReposicion: boolean;
  costoSalida?: number | null;
  facturaId?: number | null;
  facturaNumero?: string | null;
  motivoCierre?: string | null;
  aprobadaPor?: number | null;
  despachadaEn?: string | null;
  creadoPor?: number | null;
  version: number;
  lineas: { id: number; productoId: number; cantidad: number; costoSalida?: number | null }[];
  notaCredito?: NotaCreditoProveedor | null;
}

export interface Devolvible {
  recepcionId: number;
  recibidaEn: string;
  lineas: { lineaRecepcionId: number; productoId: number; recibida: number; devuelta: number; disponible: number }[];
}

export interface DevolucionRequest {
  recepcionId: number;
  motivo: string;
  esperaReposicion: boolean;
  lineas: { lineaRecepcionId: number; cantidad: number }[];
}

export interface NotaCreditoRequest {
  dte?: string;
  numeroDocumento?: string;
  fechaEmision?: string;
  iva?: number;
  total?: number;
}

export interface DevolucionPorDespachar {
  id: number;
  numero: string;
  ordenNumero: string;
  proveedorId: number;
  bodegaId: number;
  motivo: string;
  lineas: { productoId: number; cantidad: number }[];
  contenedores: {
    contenedorId: number;
    productoId: number;
    codigoBarras: string;
    numeroLote?: string | null;
    fechaVencimiento?: string | null;
    ubicacion: string;
    unidad: string;
    disponible: number;
  }[];
}

export type EstadoSolicitud = 'BORRADOR' | 'ENVIADA' | 'APROBADA' | 'RECHAZADA' | 'PARCIAL' | 'ORDENADA' | 'CANCELADA' | 'CERRADA';

export type PrioridadSolicitud = 'BAJA' | 'NORMAL' | 'ALTA' | 'URGENTE';

export interface SolicitudCompraResumen {
  prioridad?: PrioridadSolicitud;
  id: number;
  numero: string;
  sucursalId: number | null;
  sucursalNombre: string | null;
  bodegaId: number | null;
  fechaRequerida: string | null;
  motivo: string;
  estado: EstadoSolicitud;
  creadoPor: number | null;
  creadoEn: string;
  departamento?: string | null;
  montoEstimado?: number | null;
}

export interface SolicitudCompraLinea {
  id: number;
  productoId: number;
  unidadId: number | null;
  presentacionId: number | null;
  unidadNombre: string | null;
  cantidad: number;
  pendiente: number;
  proveedorSugeridoId: number | null;
  precioEstimado?: number | null;
}

export interface SolicitudCompra extends SolicitudCompraResumen {
  resueltaPor: number | null;
  resueltaEn: string | null;
  motivoResolucion: string | null;
  version: number;
  propia: boolean;
  lineas: SolicitudCompraLinea[];
  departamento?: string | null;
  centroCostoId?: number | null;
  proyectoId?: number | null;
  montoEstimado?: number | null;
  cerradaPor?: number | null;
  cerradaEn?: string | null;
  motivoCierre?: string | null;
  ordenes: { id: number; numero: string; proveedorId: number; estado: EstadoOrdenCompra }[];
}

export interface SolicitudCompraRequest {
  prioridad?: PrioridadSolicitud;
  departamento?: string;
  centroCostoId?: number;
  proyectoId?: number;
  sucursalId?: number;
  bodegaId: number | null;
  fechaRequerida: string | null;
  motivo: string;
  lineas: {
    productoId: number; unidadId?: number; presentacionId?: number; cantidad: number; proveedorSugeridoId?: number;
    precioEstimado?: number;
  }[];
}

export interface OrdenarSolicitudRequest {
  proveedorId: number;
  bodegaDestinoId: number;
  fechaEmision: string;
  lineas: { lineaId: number; cantidad: number; precioUnitario: number }[];
}

export type EstadoCotizacion = 'ABIERTA' | 'ADJUDICADA' | 'DESCARTADA' | 'DESIERTA';
export type FuentePrecio = 'COTIZACION' | 'ORDEN' | 'FACTURA';

export interface CotizacionResumen {
  id: number;
  numero: string;
  sucursalNombre: string | null;
  motivo: string;
  estado: EstadoCotizacion;
  proveedores: number;
  respuestas: number;
  creadoEn: string;
  fechaCierre?: string | null;
}

export interface CotizacionPrecio {
  lineaId: number;
  precioUnitario: number;
  precioBase: number;
  costoBase: number;
  ultimoPagado: number | null;
  mejor: boolean;
  adjudicada: boolean;
  motivo: string | null;
}

export interface CotizacionOferta {
  proveedorId: number;
  respondida: boolean;
  vencida: boolean;
  referencia: string | null;
  fecha: string | null;
  vigencia: string | null;
  plazoDias: number | null;
  diasCredito: number | null;
  condiciones: string | null;
  preciosIncluyenIva: boolean;
  flete: number;
  precios: CotizacionPrecio[];
  otrosCargos?: number;
  descuento?: number;
  garantia?: string | null;
  tardia?: boolean;
}

export interface Cotizacion {
  id: number;
  numero: string;
  sucursalId: number | null;
  sucursalNombre: string | null;
  bodegaId: number | null;
  solicitud: { id: number; numero: string } | null;
  motivo: string;
  estado: EstadoCotizacion;
  version: number;
  lineas: { id: number; productoId: number; unidadNombre: string | null; cantidad: number }[];
  ofertas: CotizacionOferta[];
  ordenes: { id: number; numero: string; proveedorId: number; estado: EstadoOrdenCompra }[];
  fechaCierre?: string | null;
  causaDesierta?: string | null;
  solicitudes?: { id: number; numero: string }[];
}

export interface CotizacionRequest {
  solicitudId?: number;
  sucursalId?: number;
  bodegaId: number | null;
  motivo: string;
  proveedores: number[];
  lineas?: { productoId: number; unidadId?: number; presentacionId?: number; cantidad: number }[];
  solicitudes?: number[];
  fechaCierre?: string;
}

export interface OfertaRequest {
  version: number;
  referencia: string | null;
  fecha: string;
  vigencia: string | null;
  plazoDias: number | null;
  diasCredito: number | null;
  condiciones: string | null;
  preciosIncluyenIva: boolean;
  flete: number | null;
  lineas: { lineaId: number; precioUnitario: number }[];
  otrosCargos?: number;
  descuento?: number;
  garantia?: string;
  motivoTardanza?: string;
}

export interface AdjudicarRequest {
  version: number;
  fechaEmision: string;
  bodegaDestinoId: number;
  lineas: { lineaId: number; proveedorId: number; motivo?: string }[];
}

export interface PrecioCompra {
  proveedorId: number;
  productoId: number;
  fecha: string;
  fuente: FuentePrecio;
  documentoId: number;
  documentoNumero: string;
  cantidadBase: number;
  precioBase: number;
  costoBase: number;
}

export interface DesviacionPrecio {
  productoId: number;
  precioBase: number;
  ultimoBase: number;
  fecha: string;
  fuente: FuentePrecio;
  documentoNumero: string;
  desviacion: number;
  excede: boolean;
}

export interface CompararPreciosRequest {
  proveedorId: number;
  preciosIncluyenIva: boolean;
  lineas: { productoId: number; unidadId?: number; presentacionId?: number; precioUnitario: number }[];
}

export type EstadoFiscal = 'NO_VERIFICADO' | 'PENDIENTE_VERIFICACION' | 'VERIFICADO' | 'OBSERVADO' | 'RECHAZADO'
  | 'INVALIDADO' | 'ERROR_VERIFICACION';

export type ResultadoVerificacion = 'VERIFICADO' | 'OBSERVADO' | 'RECHAZADO' | 'INVALIDADO';

export interface VerificacionFiscal {
  id: number;
  origen: 'MANUAL' | 'AUTOMATICA';
  resultado: EstadoFiscal;
  nota: string | null;
  adjuntoNombre: string | null;
  adjuntoTipo: string | null;
  hechoPor: number | null;
  hechoEn: string;
}

export interface VerificacionFiscalRequest {
  version: number;
  resultado: ResultadoVerificacion;
  nota: string;
  adjunto?: { nombre: string; tipo: string; contenido: string };
}

export type EstadoRecepcion = 'POR_CONFIRMAR' | 'CONFIRMADA' | 'ANULADA';

export interface RecepcionDetalle {
  id: number;
  ordenId: number;
  ordenNumero: string;
  proveedorId: number;
  estado: EstadoRecepcion;
  creadoEn: string;
  creadoPor: number;
  resueltaEn: string | null;
  bodega: BodegaDestino | null;
  bodegaDestino: BodegaDestino | null;
  otraBodega: boolean;
  pendienteRegularizacion: boolean;
  lineas: {
    lineaOrdenId: number;
    productoId: number;
    cantidad: number;
    costoImporte: number | null;
    costoUnitario: number | null;
  }[];
}

export interface FiltrosRecepcion {
  proveedorId: number | null;
  bodegaId: number | null;
  estado: EstadoRecepcion | null;
  desde: string | null;
  hasta: string | null;
  otraBodega: boolean;
  pendienteRegularizacion: boolean;
}

export type ModoExigencia = 'NUNCA' | 'SEGUN_REGLAS' | 'SIEMPRE';
export type RiesgoProveedor = 'BAJO' | 'MEDIO' | 'ALTO';
export type ModoFraccionamiento = 'APAGADO' | 'AVISAR' | 'BLOQUEAR';
export type Inspeccion = 'OPCIONAL' | 'POR_PRODUCTO' | 'POR_RIESGO' | 'SIEMPRE';
export type PerfilCompras = 'PYME' | 'EMPRESARIAL' | 'CORPORATIVO';

export interface Exigencia {
  modo: ModoExigencia;
  montoDesde: number | null;
  categorias: number[];
  departamentos: string[];
  riesgos: RiesgoProveedor[];
}

export interface ReglasCompras {
  bodegaObligatoria: boolean;
  solicitud: Exigencia;
  cotizacion: Exigencia;
  minimoOfertas: { activo: boolean; ofertas: number; montoDesde: number };
  fraccionamiento: { modo: ModoFraccionamiento; dias: number; montoLimite: number };
  homologacion: Exigencia;
  inspeccion: Inspeccion;
  precompromiso?: boolean;
}

export interface PoliticaComprasRequest extends ReglasCompras {
  version: number;
  segregacion: Omit<SegregacionCompras, 'version'>;
}

export interface PoliticaCompras extends ReglasCompras {
  version: number;
  perfil: PerfilCompras | null;
  perfilModificado: boolean;
  segregacion: SegregacionCompras;
  presupuesto: { activo: boolean; politica: string; recomendado: string | null };
  sinAplicar: string[];
}

export interface VersionPoliticaCompras {
  version: number;
  origen: 'EDICION' | 'PERFIL' | 'SEGREGACION';
  usuarioId: number | null;
  registradoEn: string;
  politica: { perfil: PerfilCompras | null };
}

export interface HallazgoPolitica {
  codigo: string;
  severidad: 'BLOQUEO' | 'AVISO';
  campo: string | null;
  mensaje: string;
}

export interface EvaluacionPolitica {
  ordenId: number;
  version: number;
  cumple: boolean;
  hallazgos: HallazgoPolitica[];
}

export type EstadoConformidad = 'PENDIENTE' | 'APROBADA' | 'RECHAZADA' | 'ANULADA';

export interface LineaConformidad {
  lineaOrdenId: number;
  tipoLinea: TipoLineaOrden;
  descripcion: string | null;
  unidad: string | null;
  cantidad: number;
  importe: number;
  cuentaContable: string | null;
  centroCostoId: number | null;
}

export interface Conformidad {
  id: number;
  numero: string;
  ordenId: number;
  ordenNumero: string;
  proveedorId: number;
  estadoOrden: EstadoOrdenCompra;
  estado: EstadoConformidad;
  fecha: string;
  hito: string | null;
  observaciones: string | null;
  evidencia: string | null;
  motivo: string | null;
  importe: number;
  registradaPor: number | null;
  registradaEn: string;
  resueltaPor: number | null;
  resueltaEn: string | null;
  version: number;
  lineas: LineaConformidad[];
}

export interface ConformidadRequest {
  ordenId: number;
  fecha: string;
  hito?: string;
  observaciones?: string;
  evidencia?: string;
  lineas: { lineaOrdenId: number; cantidad: number }[];
}

export type EstadoEmisionDte = 'PENDIENTE' | 'EN_PROCESO' | 'EMITIDO' | 'RECHAZADO' | 'INVALIDADO' | 'CANCELADA';

/** The DTE 07 or 14 Compras asked Facturación for. */
export interface EmisionDte {
  tipoDte: string;
  estado: EstadoEmisionDte;
  codigoGeneracion: string | null;
  numeroControl: string | null;
  sello: string | null;
  base: number;
  monto: number;
  descontado: boolean;
  observaciones: string | null;
}

export interface PoliticaTributaria {
  agenteRetencion: boolean;
  tasaRetencionIva: number;
  baseMinimaRetencion: number;
  emiteSujetoExcluido: boolean;
  proveedoresNoRetenibles: number[];
  // Null until the company saves it for the first time.
  version: number | null;
}

export interface VersionOferta {
  numero: number;
  oferta: OfertaRequest;
  tardia: boolean;
  registradaPor: number;
  registradaEn: string;
}

export interface AdjuntoCotizacion {
  id: number;
  proveedorId: number | null;
  nombre: string;
  tipoContenido: string;
  tamano: number;
  sha256: string;
  subidoPor: number;
  subidoEn: string;
}

export interface ExcepcionOfertas {
  id: number;
  ordenId: number;
  proveedorId: number;
  monto: number;
  motivo: string;
  estado: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA';
  pedidaPor: number;
  pedidaEn: string;
  resueltaPor: number | null;
  resueltaEn: string | null;
  motivoResolucion: string | null;
}

export type EstadoNotaProveedor = 'REGISTRADA' | 'APROBADA' | 'ANULADA';

export interface NotaProveedor {
  id: number;
  numero: string;
  tipo: '05' | '06';
  facturaId: number;
  numeroDocumento: string;
  codigoGeneracion: string | null;
  fechaEmision: string;
  subtotal: number;
  iva: number;
  total: number;
  motivo: string;
  estado: EstadoNotaProveedor;
  motivoAnulacion: string | null;
  version: number;
  proveedorId: number;
  sucursalId: number | null;
  lineas: { lineaOrdenId: number; productoId: number | null; importe: number }[];
}

export interface NotaProveedorRequest {
  tipo: '05' | '06';
  codigoGeneracion?: string;
  numeroDocumento: string;
  fechaEmision: string;
  iva: number;
  motivo: string;
  lineas: { lineaOrdenId: number; importe: number }[];
}

export interface AdjuntoDocumento {
  id: number;
  nombre: string;
  tipo: string;
  original: boolean;
  sha256: string;
  tamano: number;
  creadoPor: number;
  creadoEn: string;
}

export interface EstadoDePago {
  registrado: boolean;
  estado: string | null;
  total: number | null;
  aplicado: number | null;
  saldo: number | null;
  vencimiento: string | null;
  diasVencido: number;
  bloqueo: string | null;
  retenido?: number | null;
  pagos: { numero: string; fecha: string; formaPago: string; importe: number }[];
}

export interface AnticipoOrden {
  numero: string;
  fecha: string;
  importe: number;
  aplicado: number;
  disponible: number;
  estado: string;
}

export interface FacturaAgrupadaRequest {
  total: number;
  iva: number;
  partes: FacturaRequest[];
}

export type EstadoRevision = 'PENDIENTE' | 'APROBADA' | 'RECHAZADA' | 'DESCARTADA';

export interface RevisionOrden {
  id: number;
  ordenId: number;
  numero: number;
  estado: EstadoRevision;
  vigente: boolean;
  motivo: string;
  totalAntes: number;
  totalDespues: number;
  entregaAntes: string | null;
  entregaDespues: string | null;
  motivoResolucion: string | null;
  propuestaPor: number;
  propuestaEn: string;
  resueltaEn: string | null;
  impedimentoFirma: string | null;
  version: number;
  lineas: {
    lineaOrdenId: number; productoId: number | null; descripcion: string | null; cantidadAntes: number;
    recibidaAntes: number; pendienteAntes: number; cantidadPendiente: number; precioAntes: number;
    precioUnitario: number; descuento: number | null;
  }[];
  firmas: { nivel: number; nombre: string | null; usuarioId: number | null; decididaEn: string | null }[];
}

export interface RevisionOrdenRequest {
  version: number;
  motivo: string;
  fechaEntregaEsperada?: string;
  lineas: { lineaOrdenId: number; cantidadPendiente: number; precioUnitario?: number; descuento?: number }[];
}
