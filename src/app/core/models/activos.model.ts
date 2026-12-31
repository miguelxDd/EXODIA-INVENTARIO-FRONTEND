export type EstadoActivo = 'EN_SERVICIO' | 'DADO_DE_BAJA' | 'VENDIDO' | 'ANULADO';
export type TipoMovimientoActivo = 'ALTA' | 'MEJORA' | 'TRASLADO' | 'REVALUACION' | 'DETERIORO' | 'BAJA' | 'VENTA' | 'ANULACION';

export interface Activo {
  id: number;
  codigo: string;
  nombre: string;
  categoriaNombre: string;
  sucursalId: number | null;
  custodio: string | null;
  serie: string | null;
  origen: 'MANUAL' | 'COMPRA';
  documento: string | null;
  fechaAdquisicion: string;
  fechaServicio: string | null;
  costo: number;
  revaluacion: number;
  depreciacionAcumulada: number;
  deterioro: number;
  valorResidual: number;
  valorNeto: number;
  vidaUtilMeses: number;
  mesesDepreciados: number;
  depreciadoHasta: string | null;
  estado: EstadoActivo;
  fechaBaja: string | null;
  motivoBaja: string | null;
  precioVenta: number | null;
  resultado: number | null;
  version: number;
}

export interface MovimientoActivo {
  id: number;
  tipo: TipoMovimientoActivo;
  fecha: string;
  importe: number | null;
  sucursalAnterior: number | null;
  sucursalNueva: number | null;
  custodioAnterior: string | null;
  custodioNuevo: string | null;
  mesesAdicionales: number | null;
  motivo: string | null;
  creadoPor: number | null;
}

export interface CategoriaActivo {
  id: number;
  codigo: string;
  nombre: string;
  vidaUtilMeses: number;
  residualPorcentaje: number;
  activa: boolean;
  version: number;
}

export interface PoliticaActivos {
  permiteRevaluacion: boolean;
  permiteDeterioro: boolean;
}

export interface Depreciacion {
  id: number;
  activoId: number;
  codigo: string;
  nombre: string;
  periodo: string;
  importe: number;
  valorNeto: number;
}

export interface CorridaDepreciacion {
  periodo: string;
  depreciados: number;
  importe: number;
  yaDepreciados: number;
  omitidos: { activoId: number; codigo: string; motivo: string }[];
}

export interface FiltroActivos {
  buscar?: string;
  estado?: EstadoActivo;
  categoriaId?: number;
  sucursalId?: number;
  page: number;
  size: number;
}
