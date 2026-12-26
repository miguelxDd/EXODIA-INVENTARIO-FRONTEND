export type TratamientoIva = 'GRAVADO' | 'EXENTO' | 'NO_SUJETO';
export type TipoDocumentoTercero = '13' | '36' | '02' | '03' | '37';
export type RolTercero = 'CLIENTE' | 'PROVEEDOR';

// Catalogo pagination differs from Inventario: it returns `tamano` and `total`.
export interface CatalogoPagina<T> {
  contenido: T[];
  pagina: number;
  tamano: number;
  total: number;
}

export interface CatalogoFiltros {
  texto?: string;
  activo?: boolean;
  pagina?: number;
  tamano?: number;
}

export interface TercerosFiltros extends CatalogoFiltros {
  rol?: RolTercero;
}

interface FichaAuditoria {
  activo: boolean;
  version: number;
  creadoEn: string;
  modificadoEn: string;
  creadoPor: number;
  modificadoPor: number;
}

export interface ProductoRequest {
  sku: string;
  nombre: string;
  unidadBaseId: number;
  manejaLote: boolean;
  manejaVencimiento: boolean;
  tratamientoIva: TratamientoIva;
  codigoBarras?: string | null;
}

export interface ProductoResponse extends FichaAuditoria {
  id: number;
  sku: string;
  nombre: string;
  unidadBaseId: number;
  manejaLote: boolean;
  manejaVencimiento: boolean;
  tratamientoIva: TratamientoIva;
  codigoBarras: string | null;
}

export interface TerceroRequest {
  tipoDocumento: TipoDocumentoTercero;
  numDocumento: string;
  nombre: string;
  cliente: boolean;
  proveedor: boolean;
  nrc?: string | null;
  nombreComercial?: string | null;
  codActividad?: string | null;
  descActividad?: string | null;
  departamento?: string | null;
  municipio?: string | null;
  distrito?: string | null;
  complemento?: string | null;
  telefono?: string | null;
  correo?: string | null;
}

export interface TerceroResponse extends FichaAuditoria {
  id: number;
  tipoDocumento: TipoDocumentoTercero;
  numDocumento: string;
  nombre: string;
  cliente: boolean;
  proveedor: boolean;
  nrc?: string | null;
  nombreComercial?: string | null;
  codActividad?: string | null;
  descActividad?: string | null;
  departamento?: string | null;
  municipio?: string | null;
  distrito?: string | null;
  complemento?: string | null;
  telefono?: string | null;
  correo?: string | null;
}

export interface EstadoRequest {
  activo: boolean;
  version: number;
}
