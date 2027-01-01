export type EstadoDisputa = 'ABIERTA' | 'EN_NEGOCIACION' | 'RESUELTA' | 'CERRADA';
export type SujetoDisputa = 'FACTURA' | 'RECEPCION' | 'INSPECCION';
export type CategoriaDisputa = 'CALIDAD' | 'CANTIDAD' | 'PRECIO' | 'ENTREGA' | 'DOCUMENTO' | 'OTRO';
export type ResolucionDisputa = 'NOTA_CREDITO' | 'REPOSICION' | 'DEVOLUCION' | 'DESCUENTO_SIGUIENTE_PEDIDO';

export interface SeguimientoDisputa {
  id: number;
  estado: EstadoDisputa;
  texto: string;
  usuarioId: number;
  creadoEn: string;
  evidencia: string | null;
}

export interface Disputa {
  id: number;
  numero: string;
  ordenId: number;
  proveedorId: number;
  sucursalId: number | null;
  sujeto: SujetoDisputa;
  sujetoId: number;
  facturaId: number | null;
  categoria: CategoriaDisputa;
  motivo: string;
  monto: number;
  retienePago: boolean;
  estado: EstadoDisputa;
  resolucion: ResolucionDisputa | null;
  importeAcordado: number | null;
  detalleResolucion: string | null;
  cumplimientoId: number | null;
  version: number;
  creadoEn: string;
  creadoPor: number;
  seguimientos: SeguimientoDisputa[];
}

export interface DisputaFiltros {
  estado?: EstadoDisputa | null;
  proveedorId?: number | null;
  ordenId?: number | null;
}

export interface EvidenciaDisputa {
  nombre: string;
  tipo: string;
  contenido: string;
}

export interface AbrirDisputaRequest {
  sujeto: SujetoDisputa;
  sujetoId: number;
  facturaId?: number;
  categoria: CategoriaDisputa;
  motivo: string;
  monto: number;
  evidencia?: EvidenciaDisputa;
}

export interface SeguimientoDisputaRequest {
  version: number;
  comentario: string;
  enNegociacion?: boolean;
  evidencia?: EvidenciaDisputa;
}

export interface ResolverDisputaRequest {
  version: number;
  resolucion: ResolucionDisputa;
  importeAcordado: number;
  detalle: string;
}

export interface CerrarDisputaRequest {
  version: number;
  motivo: string;
  cumplimientoId?: number;
}
