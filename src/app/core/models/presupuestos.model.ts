export type EstadoVersionPresupuesto = 'BORRADOR' | 'EN_REVISION' | 'APROBADO' | 'VIGENTE' | 'CERRADO';
export type ControlPresupuestario = 'HARD' | 'SOFT';
export type PasoVersion = 'enviar' | 'rechazar' | 'aprobar' | 'activar' | 'cerrar';

export interface PresupuestoVersionResumen {
  id: number;
  numero: number;
  estado: EstadoVersionPresupuesto;
  nota: string | null;
  version: number;
}

export interface Presupuesto {
  id: number;
  codigo: string;
  nombre: string;
  ejercicio: number;
  versiones: PresupuestoVersionResumen[];
}

export interface LineaPresupuesto {
  cuenta: string;
  periodo: string;
  centroCostoId: number | null;
  proyectoId: number | null;
  sucursalId: number | null;
  importe: number;
}

export interface VersionPresupuesto {
  notaAprobacion?: string | null;
  id: number;
  presupuestoId: number;
  ejercicio: number;
  numero: number;
  estado: EstadoVersionPresupuesto;
  nota: string | null;
  version: number;
  total: number;
  lineas: LineaPresupuesto[];
  creadoPor: number;
  puedeAprobar: boolean;
}

export interface PoliticaPresupuestaria {
  controlDefecto: ControlPresupuestario;
  cuentaCompras: string | null;
  cuentas: { cuenta: string; control: ControlPresupuestario }[];
}

export interface DisponiblePresupuesto {
  cuenta: string;
  periodo: string;
  control: ControlPresupuestario;
  presupuestada: boolean;
  presupuestado: number;
  comprometido: number;
  consumido: number;
  ejecutadoFuera: number;
  disponible: number;
}

export interface CompromisoPresupuesto {
  id: number;
  origen: string;
  referencia: string;
  numero: string;
  cuenta: string;
  periodo: string;
  estado: 'VIGENTE' | 'CONSUMIDO' | 'LIBERADO' | 'SIN_CONTROL';
  reservado: number;
  consumido: number;
  pendiente: number;
  advertencias: string[];
}

export interface LineaEjecucion {
  cuenta: string;
  periodo: string;
  centroCostoId: number | null;
  proyectoId: number | null;
  sucursalId: number | null;
  presupuestado: number;
  comprometido: number;
  consumido: number;
  ejecutado: number;
  desviacion: number;
  porcentaje: number | null;
}

export interface EjecucionPresupuesto {
  versionId: number;
  ejercicio: number;
  lineas: LineaEjecucion[];
}
