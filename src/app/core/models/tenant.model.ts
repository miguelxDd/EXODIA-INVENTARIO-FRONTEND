export interface MarcaPublica {
  nombreComercial: string;
  colorPrimario?: string;
  /** Relative to the API, already carrying the subdomain. */
  logo?: string;
  icono?: string;
}

export type EstadoEmpresa = 'ACTIVA' | 'SUSPENDIDA' | 'BAJA';

export type EstadoComprobacion = 'COMPLETO' | 'PENDIENTE' | 'DESCONOCIDO';

export interface PuestaEnMarcha {
  completos: number;
  total: number;
  comprobaciones: { codigo: string; titulo: string; estado: EstadoComprobacion; detalle?: string; ruta: string }[];
}
