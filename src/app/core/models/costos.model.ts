export type TipoCosto = 'FLETE' | 'SEGURO' | 'ARANCEL' | 'OTRO';
export type BaseReparto = 'VALOR' | 'CANTIDAD';
export type EstadoCostoDestino = 'BORRADOR' | 'APLICANDO' | 'APLICADO' | 'REVIRTIENDO' | 'REVERTIDO' | 'ANULADO';
export type AgrupacionRentabilidad = 'PRODUCTO' | 'CLIENTE' | 'VENDEDOR' | 'SUCURSAL' | 'VENTA';

export interface RepartoCosto {
  ordenId: number;
  ordenNumero: string;
  productoId: number;
  cantidad: number;
  valor: number;
  importe: number;
  capitalizado: number | null;
  variacion: number | null;
}

export interface CostoDestino {
  notaAprobacion?: string | null;
  id: number;
  tipo: TipoCosto;
  numero: string;
  fecha: string;
  proveedorNombre: string;
  importe: number;
  base: BaseReparto;
  estado: EstadoCostoDestino;
  capitalizado: number | null;
  variacion: number | null;
  repartos: RepartoCosto[];
  creadoPor: number;
  puedeAprobar: boolean;
  /** Set when Purchasing created it from an expense invoice: read only here. */
  referencia?: string | null;
  estimado?: number | null;
}

export interface PaginaCostos {
  contenido: CostoDestino[];
  pagina: number;
  tamano: number;
  total: number;
}

export interface RegistrarCosto {
  tipo: TipoCosto;
  numero: string;
  fecha: string;
  proveedorId: number | null;
  proveedorNombre: string;
  importe: number;
  /** Without it the company setting for the type applies. */
  base?: BaseReparto;
  ordenIds: number[];
}

export interface ConfiguracionReparto {
  base: BaseReparto;
  porTipo: Partial<Record<TipoCosto, BaseReparto>>;
  basesDisponibles: BaseReparto[];
}

export interface FilaRentabilidad {
  id: number | null;
  nombre: string | null;
  cantidad: number;
  ingreso: number;
  costo: number;
  margen: number;
  margenPorcentaje: number | null;
  ingresoSinCosto: number;
}

export interface Rentabilidad {
  agrupacion: AgrupacionRentabilidad;
  desde: string;
  hasta: string;
  ingreso: number;
  costo: number;
  margen: number;
  ingresoSinCosto: number;
  filas: FilaRentabilidad[];
}

export interface Sincronizacion {
  ventas: number;
  sinCosto: number;
  retiradas: number;
}

export interface DesviacionCosto {
  productoId: number;
  nombre: string;
  cantidad: number;
  costoReal: number;
  costoEstandar: number;
  desviacion: number;
}
