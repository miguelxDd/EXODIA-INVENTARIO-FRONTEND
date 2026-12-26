import type { CatalogoPagina } from './catalogo.model';

export type EstadoVenta = 'BORRADOR' | 'CONFIRMADA' | 'DESPACHADA' | 'FACTURADA' | 'ANULADA';
export type TipoDocumentoVenta = '01' | '03';
export type EstadoDteVenta = 'BORRADOR' | 'FIRMADO' | 'TRANSMITIDO' | 'RECHAZADO' | 'CONTINGENCIA' | 'INVALIDADO';

export type VentasPagina<T> = CatalogoPagina<T>;

export interface VentaResumen {
  id: number;
  numero: string;
  clienteId: number;
  bodegaId: number;
  tipoDocumento: TipoDocumentoVenta;
  fecha: string;
  estado: EstadoVenta;
  estadoDte: EstadoDteVenta | null;
  version: number;
  subtotal: number;
  iva: number;
  total: number;
}

export interface LineaVenta {
  id: number;
  productoId: number;
  unidadId: number;
  descripcion: string | null;
  cantidad: number;
  precioUnitario: number;
  descuento: number | null;
  importe: number;
}

export interface Venta extends VentaResumen {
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
}

export interface LineaVentaRequest {
  productoId: number;
  unidadId: number;
  descripcion: string | null;
  cantidad: number;
  precioUnitario: number;
  descuento: number;
}

export interface VentaRequest {
  clienteId: number;
  bodegaId: number;
  tipoDocumento: TipoDocumentoVenta;
  fecha: string;
  observaciones: string | null;
  lineas: LineaVentaRequest[];
}

export interface VentasFiltros {
  estado?: EstadoVenta | null;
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
  unidadId: number;
  unidadNombre: string | null;
  manejaLote: boolean;
  manejaVencimiento: boolean;
  tratamientoIva: TratamientoIvaVenta | null;
  precioSugerido: number | null;
  origenPrecio: 'LISTA' | 'ULTIMA_VENTA' | null;
  existencias: number | null;
}

export interface PreparacionLineaFiltros {
  productoId: number;
  clienteId?: number | null;
  bodegaId?: number | null;
  tipoDocumento?: TipoDocumentoVenta;
  fecha?: string | null;
}

export interface ProblemaVenta {
  linea: number | null;
  productoId: number | null;
  mensaje: string;
}

export interface PrecioVenta {
  id: number;
  productoId: number;
  unidadId: number;
  precio: number;
  incluyeIva: boolean;
  vigenteDesde: string;
  vigenteHasta: string | null;
  version: number;
}

export interface PrecioVentaCambio {
  precio: number;
  incluyeIva: boolean;
  vigenteDesde: string;
  vigenteHasta: string | null;
}

export interface PrecioVentaAlta extends PrecioVentaCambio {
  productoId: number;
}
