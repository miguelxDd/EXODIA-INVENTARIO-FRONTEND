/**
 * Branch (sucursal) a warehouse belongs to. When `asignada` is false the warehouse has no branch of its own and
 * counts as the head office; `id` and `nombre` are then the head office's, and may be missing while
 * Configuración is unreachable.
 */
export interface SucursalBodega {
  id?: number;
  nombre?: string;
  asignada: boolean;
}

export interface BodegaPendiente {
  id: number;
  codigo: string;
  nombre: string;
  activa: boolean;
}

export interface BodegaResponse {
  id: number;
  codigo: string;
  nombre: string;
  direccion?: string;
  ciudad?: string;
  pais?: string;
  esProductoTerminado?: boolean;
  esConsignacion?: boolean;
  ubicacionStandbyId?: number;
  latitud?: number;
  longitud?: number;
  mapProvider?: string;
  mapPlaceId?: string;
  capacidadAreaM2?: number;
  capacidadVolumenM3?: number;
  capacidadPesoKg?: number;
  muellesCarga?: number;
  telefono?: string;
  email?: string;
  contactoResponsable?: string;
  horarioOperacion?: string;
  regimenTemperatura?: string;
  tipoOperacion?: string;
  /** Always sent by the API. */
  sucursal?: SucursalBodega;
}

/** A warehouse the session may use, with its effective branch (unassigned ones count as the head office). */
export interface BodegaOpcion {
  id: number;
  codigo: string;
  nombre: string;
  sucursalId: number | null;
}

export interface CrearBodegaRequest {
  codigo: string;
  nombre: string;
  /** Omitted: the server assigns the head office. */
  sucursalId?: number;
  direccion?: string;
  ciudad?: string;
  pais?: string;
  esProductoTerminado?: boolean;
  esConsignacion?: boolean;
  latitud?: number;
  longitud?: number;
  mapProvider?: string;
  mapPlaceId?: string;
  capacidadAreaM2?: number;
  capacidadVolumenM3?: number;
  capacidadPesoKg?: number;
  muellesCarga?: number;
  telefono?: string;
  email?: string;
  contactoResponsable?: string;
  horarioOperacion?: string;
  regimenTemperatura?: string;
  tipoOperacion?: string;
}

export interface ActualizarBodegaRequest {
  nombre?: string;
  /**
   * The first assignment is free. Changing an assigned branch requires an empty warehouse with no open work
   * (409 INV-SUC-002); sending the current one does nothing.
   */
  sucursalId?: number;
  direccion?: string;
  ciudad?: string;
  pais?: string;
  esProductoTerminado?: boolean;
  esConsignacion?: boolean;
  latitud?: number;
  longitud?: number;
  mapProvider?: string;
  mapPlaceId?: string;
  capacidadAreaM2?: number;
  capacidadVolumenM3?: number;
  capacidadPesoKg?: number;
  muellesCarga?: number;
  telefono?: string;
  email?: string;
  contactoResponsable?: string;
  horarioOperacion?: string;
  regimenTemperatura?: string;
  tipoOperacion?: string;
  ubicacionStandbyId?: number;
  /** Stored optional fields to empty; latitude and longitude go together and the standby location never empties. */
  limpiar?: ClearableBodegaField[];
}

export const CLEARABLE_BODEGA_FIELDS = [
  'direccion', 'ciudad', 'latitud', 'longitud', 'capacidadAreaM2', 'capacidadVolumenM3', 'capacidadPesoKg',
  'muellesCarga', 'telefono', 'email', 'contactoResponsable', 'horarioOperacion',
] as const;
export type ClearableBodegaField = typeof CLEARABLE_BODEGA_FIELDS[number];
