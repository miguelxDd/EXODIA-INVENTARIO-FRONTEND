import { ScopeSegment } from './existencias.model';

export interface SalidaVentaContenedor {
  contenedorId: number;
  codigoBarras: string;
  numeroLote?: string | null;
  fechaVencimiento?: string | null;
  ubicacionId?: number | null;
  ubicacionCodigo?: string | null;
  cantidad: number;
  ubicacionRuta?: ScopeSegment[] | null;
}

export interface SalidaVentaLinea {
  productoId: number;
  unidadId: number;
  cantidad: number;
  contenedores: SalidaVentaContenedor[];
}

export interface SalidaVenta {
  ventaId: number;
  lineas: SalidaVentaLinea[];
}
