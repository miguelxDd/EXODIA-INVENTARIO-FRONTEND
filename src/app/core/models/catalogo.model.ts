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

export type TipoProducto = 'SIMPLE' | 'KIT';
export type CategoriaInventario = '01' | '02' | '03' | '04';

export interface PaisMh {
  codigo: string;
  nombre: string;
}

export interface UnidadesMh {
  catalogo: { codigo: number; nombre: string }[];
  equivalencias: { unidadBaseId: number; codigo: number }[];
}

export interface ProductoProveedorRequest {
  proveedorId: number;
  codigoProveedor?: string | null;
  unidadCompraId?: number | null;
  costo?: number | null;
  principal?: boolean;
}

export interface ProductoProveedorResponse {
  id: number;
  productoId: number;
  sku: string;
  productoNombre: string;
  productoActivo: boolean;
  proveedorId: number;
  proveedorNombre: string;
  proveedorDocumento: string;
  proveedorActivo: boolean;
  codigoProveedor: string | null;
  unidadCompraId: number;
  costo: number | null;
  principal: boolean;
  version: number;
}

export interface ComponenteKitLinea {
  productoId: number;
  cantidad: number;
}

export interface ComponentesKitResponse {
  kitId: number;
  version: number;
  componentes: (ComponenteKitLinea & { sku: string; nombre: string; unidadBaseId: number; activo: boolean })[];
}

export interface CatalogoFiltros {
  texto?: string;
  activo?: boolean;
  pagina?: number;
  tamano?: number;
}

export interface ProductosFiltros extends CatalogoFiltros {
  /** Includes the products of its subcategories. */
  categoriaId?: number | null;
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

export interface ProductoImagen {
  miniatura: string;
  mediana: string;
  grande: string;
}

export interface ProductoImagenSubida extends ProductoImagen {
  ancho: number;
  alto: number;
  bytes: number;
}

export type VarianteImagen = keyof ProductoImagen;

export interface ProductoRequest {
  sku: string;
  nombre: string;
  unidadBaseId: number;
  manejaLote: boolean;
  manejaVencimiento: boolean;
  tratamientoIva: TratamientoIva;
  codigoBarras?: string | null;
  tipo?: TipoProducto;
  categoriaInventario?: CategoriaInventario;
  unidadMedidaMh?: number | null;
  /** 0 removes the commercial category; leaving it out keeps it. */
  categoriaId?: number;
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
  // Read only: the server rejects it in creations and updates.
  gtin14?: string | null;
  tipo?: TipoProducto;
  categoriaInventario?: CategoriaInventario;
  unidadMedidaMh?: number | null;
  imagen?: ProductoImagen | null;
  categoriaId?: number | null;
  categoriaNombre?: string | null;
  // Only in lookups by code, when the code belongs to a presentation.
  presentacion?: { id: number; nombre: string; factor: number; activo: boolean; gtin14?: string | null };
  presentacionId?: number;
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
  codigoPais?: string | null;
}

/** Un dato omitido no cambia; en blanco queda vacío. */
export type DatosFiscalesRequest = Partial<Record<'numDocumento' | 'nrc' | 'codActividad' | 'descActividad'
  | 'departamento' | 'municipio' | 'distrito' | 'complemento' | 'correo', string>> & { version: number; motivo: string };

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
  codigoPais?: string | null;
}

export interface EstadoRequest {
  activo: boolean;
  version: number;
}

export interface CategoriaRequest {
  codigo: string;
  nombre: string;
  padreId?: number | null;
}

export interface CategoriaResponse {
  id: number;
  padreId: number | null;
  codigo: string;
  nombre: string;
  /** Names from the root, separated by «/». */
  ruta: string;
  nivel: number;
  activo: boolean;
  version: number;
}
