import type { DocumentoRequest } from './respaldo.model';

export interface RecepcionResponse {
  id: number;
  numeroRecepcion: string;
  bodegaId: number;
  tipoRecepcion: string;
  referenciaOrigenId?: number;
  proveedorId?: number;
  estado: string;
  comentarios?: string;
  lineas: RecepcionLineaResponse[];
  creadoEn: string;
  creadoPor?: number | null;
}

export interface RecepcionLineaResponse {
  id: number;
  contenedorId: number;
  codigoBarras: string;
  productoId: number;
  unidadId: number;
  ubicacionId: number;
  cantidad: number;
  precioUnitario?: number;
  numeroLote?: string;
  fechaVencimiento?: string;
  barcodeGenerado?: boolean;
  barcodeReutilizado?: boolean;
  cantidadMerma?: number | null;
  numeroSerie?: string | null;
  infoGarantia?: string | null;
  paisOrigenCodigo?: string | null;
}

export interface CrearRecepcionRequest {
  bodegaId: number;
  tipoRecepcion: string;
  referenciaOrigenId?: number;
  proveedorId?: number;
  comentarios?: string;
  lineas: RecepcionLineaRequest[];
  documento?: DocumentoRequest;
}

export interface RecepcionLineaRequest {
  productoId: number;
  unidadId: number;
  ubicacionId?: number;
  cantidad: number;
  cantidadMerma?: number;
  aplicarMermaSugerida?: boolean;
  precioUnitario?: number;
  numeroLote?: string;
  fechaVencimiento?: string;
  proveedorId?: number;
  codigoBarras?: string;
  codigoNuevo?: boolean;
  numeroSerie?: string;
  infoGarantia?: string;
  paisOrigenCodigo?: string;
}
