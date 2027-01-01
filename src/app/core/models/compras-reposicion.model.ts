export interface SugerenciaReposicion {
  productoId: number;
  producto: string;
  bodegaId: number;
  origen: 'REGLA' | 'CONSUMO';
  existencia: number;
  enCamino: number;
  consumoDiario: number;
  plazoDias: number;
  puntoPedido: number;
  objetivo: number;
  cantidadBase: number;
  unidadBaseId: number;
  proveedorId: number | null;
  proveedor: string | null;
  unidadId: number | null;
  presentacionId: number | null;
  unidad: string | null;
  cantidad: number;
  precio: number | null;
  fechaRequerida: string;
}

export interface ConversionReposicionRequest {
  bodegaId: number;
  proveedorId?: number;
  lineas: { productoId: number; cantidadBase?: number }[];
}

export interface ConversionReposicion {
  tipo: 'SOLICITUD' | 'ORDEN';
  documentoId: number;
}

export interface ParametroReposicionRequest {
  bodegaId?: number;
  categoriaId?: number;
  productoId?: number;
  diasHistoria?: number;
  diasSeguridad?: number;
  diasCobertura?: number;
  plazoDias?: number;
  proveedorId?: number;
  excluir?: boolean;
}

export interface ParametroReposicion {
  id: number;
  bodegaId: number | null;
  categoriaId: number | null;
  productoId: number | null;
  diasHistoria: number | null;
  diasSeguridad: number | null;
  diasCobertura: number | null;
  plazoDias: number | null;
  proveedorId: number | null;
  excluir: boolean | null;
}
