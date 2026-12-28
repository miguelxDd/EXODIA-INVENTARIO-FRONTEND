export type ScopeType =
  | 'BODEGA' | 'ZONA' | 'PASILLO' | 'ESTANTE' | 'NIVEL' | 'UBICACION' | 'CONTENEDOR' | 'LOTE' | 'PRODUCTO';

export type ExpiryLight = 'VENCIDO' | 'CRITICO' | 'PROXIMO' | 'VIGENTE' | 'SIN_VENCIMIENTO';

export interface ScopeSegment {
  tipo: ScopeType;
  id: number;
  codigo: string;
  nombre: string;
}

export interface Scope extends ScopeSegment {
  codigoBarras?: string | null;
  bodegaId?: number | null;
  productoId?: number | null;
  ruta: ScopeSegment[];
}

export interface ScopeTotals {
  productos: number;
  lotes: number;
  contenedores: number;
  saldo: number;
  reservado: number;
  noDisponible: number;
  disponible: number;
  enTransito: number;
  vencimientos: Partial<Record<ExpiryLight, number>>;
}

export interface ScopeLot {
  loteId?: number | null;
  numeroLote: string;
  codigoBarras?: string | null;
  fechaVencimiento?: string | null;
  semaforo: ExpiryLight;
  saldo: number;
  reservado: number;
  noDisponible: number;
  disponible: number;
  enTransito: number;
  contenedores: number;
}

export interface ScopeProduct {
  productoId: number;
  unidadId: number;
  unidad: string;
  saldo: number;
  reservado: number;
  noDisponible: number;
  disponible: number;
  enTransito: number;
  contenedores: number;
  proximoVencimiento?: string | null;
  semaforo: ExpiryLight;
  lotes: ScopeLot[];
}

export interface ScopeContainer {
  contenedorId: number;
  codigoBarras: string;
  sscc?: string | null;
  productoId: number;
  unidadId: number;
  loteId?: number | null;
  numeroLote?: string | null;
  fechaVencimiento?: string | null;
  semaforo: ExpiryLight;
  estado: string;
  saldo: number;
  reservado: number;
  disponible: number;
  bodegaId: number;
  ubicacionId?: number | null;
  ubicacionCodigo?: string | null;
  nodoCodigo?: string | null;
}

export interface ScopeChild {
  tipo: ScopeType;
  id: number;
  codigo: string;
  codigoBarras?: string | null;
  nombre: string;
  contenedores: number;
  productos: number;
  saldo: number;
}

export interface ScopeMovement {
  operacionId: number;
  fecha: string;
  tipo: string;
  cantidad: number;
  contenedorId: number;
  codigoBarras: string;
  productoId: number;
  numeroLote?: string | null;
  ubicacionId?: number | null;
  referenciaTipo?: string | null;
  referenciaId?: number | null;
  referenciaLineaId?: number | null;
  creadoPor?: number | null;
}

export interface ScopePage<T> {
  contenido: T[];
  pagina: number;
  tamanio: number;
  totalElementos: number;
  totalPaginas: number;
}

export interface ScopeSheet {
  alcance: Scope;
  semaforo: { diasCritico: number; diasAlerta: number };
  totales: ScopeTotals;
  productos: ScopePage<ScopeProduct>;
  contenedores: ScopePage<ScopeContainer>;
  hijos: ScopeChild[];
  ultimosMovimientos: ScopeMovement[];
}

export interface ScopePaging {
  readonly page: number;
  readonly size: number;
  readonly productPage: number;
  readonly productSize: number;
}

export type ScopeQuery = { readonly tipo: ScopeType; readonly id: number } | { readonly codigo: string };
