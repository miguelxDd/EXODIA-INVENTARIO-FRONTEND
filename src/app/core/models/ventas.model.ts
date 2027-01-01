import { ScopeType } from './existencias.model';
import type { CatalogoPagina } from './catalogo.model';

export type EstadoVenta = 'BORRADOR' | 'CONFIRMADA' | 'DESPACHADA' | 'FACTURADA' | 'ANULADA' | 'REVERTIDA';
export type TipoDocumentoVenta = '01' | '03';
export type EstadoDteVenta = 'BORRADOR' | 'FIRMADO' | 'TRANSMITIDO' | 'RECHAZADO' | 'CONTINGENCIA' | 'INVALIDADO';

export type TipoDescuento = 'MONTO' | 'PORCENTAJE';

export type VentasPagina<T> = CatalogoPagina<T>;

export interface ReferenciaEstablecimiento {
  id: number;
  nombre: string;
  codigo: string;
}

export interface VentaResumen {
  sucursal?: ReferenciaEstablecimiento | null;
  puntoVenta?: ReferenciaEstablecimiento | null;
  id: number;
  numero: string;
  clienteId: number;
  bodegaId: number;
  tipoDocumento: TipoDocumentoVenta;
  fecha: string;
  estado: EstadoVenta;
  estadoDte: EstadoDteVenta | null;
  reservaEstado?: ReservaEstadoVenta | null;
  reservaVenceEn?: string | null;
  version: number;
  subtotal: number;
  iva: number;
  total: number;
}

export interface LineaVenta {
  id: number;
  productoId: number;
  unidadId: number | null;
  presentacionId?: number | null;
  unidadNombre?: string | null;
  factor?: number | null;
  cantidadBase?: number | null;
  unidadBaseId?: number | null;
  unidadMedidaMh?: number | null;
  precioLista?: number | null;
  precioListaSugerido?: boolean;
  descripcion: string | null;
  cantidad: number;
  precioUnitario: number;
  descuento: number | null;
  tipoDescuento?: TipoDescuento;
  descuentoPorcentaje?: number | null;
  importe: number;
  numeroLote?: string | null;
  contenedorId?: number | null;
  contenedorCodigo?: string | null;
  descuentoPromocion?: number;
  tratamientoIva?: TratamientoIvaVenta;
  promociones?: PromocionAplicada[];
  componentes?: ComponenteVenta[];
  cantidadDevuelta?: number;
}

export interface Venta extends VentaResumen {
  condicion?: CondicionVenta;
  cxcError?: string | null;
  vendedorId?: number | null;
  cotizacionId?: number | null;
  cotizacionNumero?: string | null;
  pedidoId?: number | null;
  pedidoNumero?: string | null;
  canal?: string | null;
  observaciones: string | null;
  despachoId: number | null;
  despachadaEn: string | null;
  codigoGeneracion: string | null;
  numeroControl: string | null;
  facturadaEn: string | null;
  creadoEn: string;
  creadoPor: number;
  modificadoEn: string | null;
  modificadoPor: number | null;
  motivoDespacho?: string | null;
  despachoIncierto?: boolean;
  lineas: LineaVenta[];
  cupon?: string | null;
  gravado?: number;
  exento?: number;
  noSujeto?: number;
  descuentoTotal?: number;
  ahorro?: number;
  respaldoEstado?: 'PENDIENTE' | 'REGISTRADO' | null;
  respaldoError?: string | null;
  totalPorFacturar?: number;
  motivoCierre?: string | null;
  cerradaEn?: string | null;
}

export interface InvalidacionVentaRequest {
  version: number;
  motivo: string;
  responsable: PersonaAnulacion;
  solicitante: PersonaAnulacion;
}

export interface DevolucionPorRecibir {
  devolucionId: number;
  numero: string;
  ventaId: number;
  ventaNumero: string;
  bodegaId: number;
  motivo: string;
  aprobadaEn: string;
  lineas: { productoId: number; unidadId: number; cantidad: number }[];
}

export type EstadoDevolucionVenta = 'SOLICITADA' | 'APROBADA' | 'RECIBIDA' | 'RECHAZADA' | 'ANULADA';

export type EfectoFiscalDevolucion = 'NOTA_CREDITO' | 'REEMPLAZO' | 'RESCISION';

export interface DevolucionVenta {
  notaAprobacion?: string | null;
  id: number;
  numero: string;
  estado: EstadoDevolucionVenta;
  motivo: string;
  lineas: { lineaId: number; cantidad: number }[];
  creadoEn: string;
  recepcionConfirmada: boolean;
  efectoPendiente?: boolean;
  efectoFiscal?: EfectoFiscalDevolucion | null;
}

export type ReservaEstadoVenta = 'APARTADA' | 'EN_DUDA';
export type EstadoApartado = 'PENDIENTE' | 'PARCIAL' | 'CUMPLIDA' | 'CANCELADA' | 'EXPIRADA';

export interface LoteDisponible {
  contenedorId: number;
  codigoContenedor: string;
  numeroLote: string | null;
  fechaVencimiento: string | null;
  disponible: number;
}

export interface ReservaDeVenta {
  productoId: number;
  sku: string | null;
  nombre: string | null;
  contenedorId: number | null;
  codigoContenedor: string | null;
  cantidad: number;
  pendiente: number;
  estado: EstadoApartado;
  venceEn: string | null;
}

export interface TramoUbicacion {
  tipo: ScopeType;
  codigo: string;
  nombre: string;
}

export interface ContenedorSalido {
  codigo: string;
  numeroLote: string | null;
  fechaVencimiento: string | null;
  ubicacion: string | null;
  cantidad: number;
  ubicacionRuta?: TramoUbicacion[] | null;
}

export interface SalidaDeVenta {
  productoId: number;
  sku: string | null;
  nombre: string | null;
  unidadNombre: string | null;
  cantidad: number;
  contenedores: ContenedorSalido[];
}

export interface InventarioVenta {
  reservas: ReservaDeVenta[] | null;
  salida: SalidaDeVenta[] | null;
  avisos: string[];
}

export interface LineaVentaRequest {
  productoId: number;
  unidadId?: number;
  presentacionId?: number;
  descripcion: string | null;
  cantidad: number;
  precioUnitario: number;
  descuento?: number;
  tipoDescuento?: TipoDescuento;
  descuentoPorcentaje?: number;
  numeroLote?: string;
  contenedorId?: number;
}

export interface VentaRequest {
  puntoVentaId?: number;
  clienteId: number;
  bodegaId: number;
  tipoDocumento: TipoDocumentoVenta;
  fecha: string;
  observaciones: string | null;
  lineas: LineaVentaRequest[];
  cupon?: string | null;
  canal?: string;
}

export interface VentasFiltros {
  sucursalId?: number | null;
  puntoVentaId?: number | null;
  estado?: EstadoVenta | null;
  reservaEstado?: ReservaEstadoVenta | null;
  clienteId?: number | null;
  desde?: string | null;
  hasta?: string | null;
  q?: string;
  pagina?: number;
  tamano?: number;
}

export type TratamientoIvaVenta = 'GRAVADO' | 'EXENTO' | 'NO_SUJETO';

export interface PreparacionLinea {
  productoId: number;
  sku: string | null;
  nombre: string;
  activo: boolean;
  unidadId: number | null;
  presentacionId?: number | null;
  unidadNombre: string | null;
  factor?: number;
  unidadBaseId?: number;
  precioListaSugerido?: boolean;
  listaPrecioNombre?: string | null;
  opciones?: OpcionVenta[];
  manejaLote: boolean;
  manejaVencimiento: boolean;
  tratamientoIva: TratamientoIvaVenta | null;
  precioSugerido: number | null;
  origenPrecio: 'LISTA' | 'ULTIMA_VENTA' | null;
  existencias: number | null;
  kit?: boolean;
  promociones?: PromocionAplicada[];
  ahorro?: number;
}

export interface OpcionVenta {
  unidadId: number | null;
  presentacionId: number | null;
  nombre: string | null;
  factor: number;
  decimales: number | null;
}

export interface PreparacionLineaFiltros {
  productoId: number;
  unidadId?: number | null;
  presentacionId?: number | null;
  clienteId?: number | null;
  bodegaId?: number | null;
  tipoDocumento?: TipoDocumentoVenta;
  fecha?: string | null;
  canal?: string | null;
  puntoVentaId?: number | null;
  cantidad?: number | null;
}

export interface ProblemaVenta {
  // 1-based position of the line in the sale.
  linea: number | null;
  productoId: number | null;
  mensaje: string;
}

export interface PrecioVenta {
  id: number;
  productoId: number;
  unidadId: number | null;
  presentacionId?: number | null;
  precio: number;
  incluyeIva: boolean;
  vigenteDesde: string;
  vigenteHasta: string | null;
  version: number;
  // 0 is the General list.
  listaId?: number;
  desdeCantidad?: number;
}

export interface PrecioVentaCambio {
  precio: number;
  incluyeIva: boolean;
  vigenteDesde: string;
  vigenteHasta: string | null;
}

export interface PrecioVentaAlta extends PrecioVentaCambio {
  productoId: number;
  unidadId?: number;
  presentacionId?: number;
  listaId?: number;
  desdeCantidad?: number;
}

export interface AlcanceLista {
  clienteId: number | null;
  canal: string | null;
  sucursalId: number | null;
}

export interface ListaPreciosCambio {
  codigo: string;
  nombre: string;
  vigenteDesde: string;
  vigenteHasta: string | null;
  prioridad: number;
  activa: boolean;
  alcances: AlcanceLista[];
}

export interface ListaPrecios extends ListaPreciosCambio {
  id: number;
  version: number;
}

export interface CanalVentaCambio {
  codigo: string;
  nombre: string;
  activo: boolean;
  predeterminado: boolean;
}

export interface CanalVenta extends CanalVentaCambio {
  id: number;
  version: number;
}

export type NivelPrecio = 'PACTADO' | 'CLIENTE' | 'CANAL_SUCURSAL' | 'CANAL' | 'SUCURSAL' | 'GENERAL';

export interface PrecioAplicableFiltros {
  productoId: number;
  unidadId?: number | null;
  presentacionId?: number | null;
  clienteId?: number | null;
  canal?: string | null;
  sucursalId?: number | null;
  cantidad?: number | null;
  tipoDocumento: TipoDocumentoVenta;
  fecha: string;
}

export interface PrecioAplicable {
  precio: number | null;
  origen: 'LISTA' | 'ULTIMA_VENTA' | null;
  desdeLaBase: boolean;
  listaPrecioId: number | null;
  listaPrecioNombre: string | null;
  nivelPrecio: NivelPrecio | null;
  canal: string | null;
}

export interface PromocionAplicada {
  promocionId: number;
  version: number;
  nombre: string;
  tipo: string;
  descuento: number;
}

export interface ComponenteVenta {
  productoId: number;
  unidadId: number;
  sku: string | null;
  nombre: string | null;
  cantidad: number;
}

export interface LineaCalculoRequest {
  productoId: number;
  unidadId?: number;
  presentacionId?: number;
  cantidad: number;
  precioUnitario: number;
  descuento?: number;
  tipoDescuento?: TipoDescuento;
  descuentoPorcentaje?: number;
}

export interface CalculoVentaRequest {
  canal?: string | null;
  puntoVentaId?: number | null;
  clienteId: number | null;
  bodegaId: number | null;
  tipoDocumento: TipoDocumentoVenta;
  cupon: string | null;
  ventaId: number | null;
  lineas: LineaCalculoRequest[];
}

export interface CalculoVenta {
  subtotal: number;
  iva: number;
  total: number;
  gravado: number;
  exento: number;
  noSujeto: number;
  descuentoTotal: number;
  ahorro: number;
  problemaCupon: string | null;
  requiereAutorizacion: boolean;
  lineas: LineaVenta[];
}

export interface ExistenciaProducto {
  productoId: number;
  /** In the base unit, net of reservations; for a kit, how many can be assembled. Null if unknown. */
  existencias: number | null;
  unidadNombre: string | null;
  kit: boolean;
}

export type EstadoIncidencia = 'ABIERTA' | 'EN_CORRECCION' | 'RESUELTA';
export type CausaRechazo = 'RECEPTOR' | 'CALCULO' | 'FECHA' | 'NUMERACION' | 'EMISOR' | 'OTRO'
  | 'SIN_RESPUESTA' | 'INVALIDADO' | 'CORRECCION';

export interface IncidenciaFiscal {
  estado: EstadoIncidencia;
  causa: CausaRechazo;
  motivo: string | null;
  abiertaEn: string;
  venceEn: string;
  fueraDePlazo: boolean;
  resueltaEn: string | null;
}

export interface DocumentoFiscalVenta {
  intento: number;
  tipoDocumento: TipoDocumentoVenta;
  codigoGeneracion: string;
  numeroControl: string | null;
  estado: string;
  observaciones: string | null;
  registradoEn: string;
}

export interface FiscalVenta {
  situacion: 'SIN_DOCUMENTO' | 'PENDIENTE' | 'EMITIDO' | 'RECHAZADO' | 'INVALIDADO';
  incidencia: IncidenciaFiscal | null;
  documentos: DocumentoFiscalVenta[];
  correcciones: CorreccionFiscalVenta[];
}

export interface CorreccionFiscalVenta {
  id: number;
  estado: 'PENDIENTE' | 'EMITIDA' | 'COMPLETADA' | 'RECHAZADA' | 'DESCARTADA';
  documentoNuevo: boolean;
  invalidaAnterior: boolean;
  tipoAnterior: TipoDocumentoVenta;
  tipoNuevo: TipoDocumentoVenta;
  totalAnterior: number;
  totalNuevo: number;
  motivo: string;
  error: string | null;
  solicitadaEn: string;
}

export interface LineaCorreccionRequest {
  lineaId: number;
  precioUnitario?: number;
  descuento?: number;
}

export interface CalculoCorreccion {
  tipoAnterior: TipoDocumentoVenta;
  tipoNuevo: TipoDocumentoVenta;
  totalAnterior: number;
  totalNuevo: number;
  subtotalNuevo: number;
  ivaNuevo: number;
  documentoNuevo: boolean;
  invalidaAnterior: boolean;
  lineas: {
    lineaId: number;
    descripcion: string | null;
    cantidad: number;
    precioUnitario: number;
    descuento: number;
    importe: number;
  }[];
}

export interface PersonaAnulacion {
  nombre: string;
  tipoDocumento: string;
  numDocumento: string;
}

export interface CorreccionFiscalRequest {
  version: number;
  tipoDocumento: TipoDocumentoVenta;
  lineas: LineaCorreccionRequest[];
  motivo: string;
  totalConfirmado: number;
  responsable?: PersonaAnulacion;
  solicitante?: PersonaAnulacion;
}

export interface IncidenciaResumen {
  ventaId: number;
  ventaNumero: string;
  clienteId: number;
  tipoDocumento: TipoDocumentoVenta;
  total: number;
  estado: EstadoIncidencia;
  causa: CausaRechazo;
  motivo: string | null;
  venceEn: string;
  fueraDePlazo: boolean;
}

export type EstadoCotizacionVenta = 'BORRADOR' | 'ENVIADA' | 'ACEPTADA' | 'RECHAZADA' | 'VENCIDA' | 'ANULADA';

export type CondicionVenta = 'CONTADO' | 'CREDITO';

export interface CotizacionVentaRequest extends VentaRequest {
  vigenteHasta?: string;
  condicion?: CondicionVenta;
}

export interface CotizacionVentaResumen {
  id: number;
  numero: string;
  revision: number;
  estado: EstadoCotizacionVenta;
  clienteId: number;
  tipoDocumento: TipoDocumentoVenta;
  fecha: string;
  vigenteHasta: string;
  total: number;
  ventaId: number | null;
  ventaNumero: string | null;
  pedidoId?: number | null;
  pedidoNumero?: string | null;
  sucursal: ReferenciaEstablecimiento | null;
  puntoVenta: ReferenciaEstablecimiento | null;
  version: number;
}

export interface LineaCotizacionVenta {
  id: number;
  productoId: number;
  unidadId: number | null;
  presentacionId: number | null;
  unidadNombre: string | null;
  factor: number;
  cantidadBase: number;
  unidadBaseId: number;
  descripcion: string | null;
  cantidad: number;
  cantidadAceptada: number | null;
  precioUnitario: number;
  precioLista: number | null;
  listaPrecioNombre: string | null;
  tipoDescuento: TipoDescuento;
  descuentoPorcentaje: number | null;
  descuento: number;
  descuentoPromocion: number;
  promociones: string[];
  importe: number;
  disponible: number | null;
}

export interface CotizacionVenta extends CotizacionVentaResumen {
  bodegaId: number;
  condicion: CondicionVenta;
  canal: string | null;
  cupon: string | null;
  observaciones: string | null;
  vendedorId: number;
  vendedorNombre: string | null;
  subtotal: number;
  iva: number;
  descuentoTotal: number;
  motivo: string | null;
  lineas: LineaCotizacionVenta[];
  revisiones: { revision: number; total: number; creadoEn: string }[];
}

export interface CotizacionesVentaFiltros {
  estado?: EstadoCotizacionVenta | null;
  clienteId?: number | null;
  q?: string | null;
  pagina?: number;
  tamano?: number;
}

export type EstadoPedidoVenta = 'BORRADOR' | 'CONFIRMADO' | 'PARCIAL' | 'ATENDIDO' | 'CERRADO' | 'CANCELADO';
export type ApartadoPedido = 'APARTADA' | 'VENCIDA' | 'EN_DUDA';

export interface PedidoVentaResumen {
  id: number;
  numero: string;
  estado: EstadoPedidoVenta;
  apartado: ApartadoPedido | null;
  reservaVenceEn: string | null;
  clienteId: number;
  tipoDocumento: TipoDocumentoVenta;
  fecha: string;
  total: number;
  sucursal: ReferenciaEstablecimiento | null;
  puntoVenta: ReferenciaEstablecimiento | null;
  version: number;
}

export interface AvanceLineaPedido {
  lineaId: number;
  pedida: number;
  enVenta: number;
  despachada: number;
  devuelta: number;
  cancelada: number;
  pendiente: number;
  apartada: number | null;
}

export interface EntregaPedidoVenta {
  ventaId: number;
  numero: string;
  estado: EstadoVenta;
  fecha: string;
  total: number;
}

export interface PedidoVenta extends PedidoVentaResumen {
  bodegaId: number;
  condicion: CondicionVenta;
  canal: string | null;
  cupon: string | null;
  observaciones: string | null;
  vendedorId: number;
  vendedorNombre: string | null;
  subtotal: number;
  iva: number;
  descuentoTotal: number;
  motivo: string | null;
  cotizacionId: number | null;
  cotizacionNumero: string | null;
  creadoEn: string;
  lineas: LineaCotizacionVenta[];
  avance: AvanceLineaPedido[];
  entregas: EntregaPedidoVenta[];
}

export interface PedidosVentaFiltros {
  estado?: EstadoPedidoVenta | null;
  clienteId?: number | null;
  q?: string | null;
  pagina?: number;
  tamano?: number;
}

export interface EntregaLineaRequest {
  lineaId: number;
  cantidad: number;
  numeroLote?: string;
  contenedorId?: number;
}
