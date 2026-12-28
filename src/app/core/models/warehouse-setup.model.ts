export type WarehouseTypeCategory = 'ZONA' | 'UBICACION';
export type ZonePriority = 'DESEMPATE' | 'ZONA_PRIMERO';

export interface WarehouseType {
  codigo: string;
  nombre: string;
  nombreSistema: string;
  activo: boolean;
  orden: number;
  retirado: boolean;
  desactivable: boolean;
  motivoFijo?: string | null;
  efecto: string;
  despacha: boolean;
  reserva: boolean;
  exigeMotivo: boolean;
}

export interface WarehouseSetup {
  version: number;
  mermaExigeApartar: boolean;
  prioridadZona: ZonePriority;
  tiposZona: WarehouseType[];
  tiposUbicacion: WarehouseType[];
}

export interface WarehouseTypeChange {
  categoria: WarehouseTypeCategory;
  codigo: string;
  /** Empty goes back to the system name. */
  nombre?: string;
  activo?: boolean;
  orden?: number;
}

export interface WarehouseSetupChange {
  version: number;
  mermaExigeApartar?: boolean;
  prioridadZona?: ZonePriority;
  tipos?: WarehouseTypeChange[];
}

export type DefaultLocationKind = 'recibo' | 'merma' | 'despacho' | 'cuarentena';
export type DefaultLocationOrigin = 'CONFIGURADA' | 'AUTOMATICA' | 'NINGUNA';

export interface DefaultLocationChoice {
  configuradaId?: number | null;
  efectivaId?: number | null;
  efectivaCodigo?: string | null;
  origen: DefaultLocationOrigin;
}

export type DefaultLocations = { bodegaId: number; version: number } & Record<DefaultLocationKind, DefaultLocationChoice>;

/** The four values replace the saved ones; an empty one lets the server choose. */
export type DefaultLocationsChange = { version: number } & Record<DefaultLocationKind, number | null>;
