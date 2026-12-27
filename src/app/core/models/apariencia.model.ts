export type ModoColor = 'CLARO' | 'OSCURO' | 'SISTEMA';
export type Densidad = 'COMODA' | 'COMPACTA';
export type Redondeo = 'NINGUNO' | 'SUAVE' | 'MEDIO' | 'AMPLIO';
export type NavegacionDisposicion = 'LATERAL' | 'SUPERIOR';

export interface AparienciaResponse {
  readonly usarColoresMarca: boolean;
  readonly colorPrimario: string | null;
  readonly colorSecundario: string | null;
  readonly colorPrimarioEfectivo: string | null;
  readonly colorSecundarioEfectivo: string | null;
  readonly modoColor: ModoColor;
  readonly densidad: Densidad;
  readonly redondeo: Redondeo;
  readonly navegacion: NavegacionDisposicion;
  readonly menuColapsado: boolean;
  readonly tieneLogo: boolean;
  readonly version: number;
  readonly sustitutoGs1?: string | null;
}

export interface AparienciaRequest {
  readonly usarColoresMarca: boolean;
  readonly colorPrimario: string | null;
  readonly colorSecundario: string | null;
  readonly modoColor: ModoColor;
  readonly densidad: Densidad;
  readonly redondeo: Redondeo;
  readonly navegacion: NavegacionDisposicion;
  readonly menuColapsado: boolean;
  readonly version: number;
  // Absent keeps it; empty removes it.
  readonly sustitutoGs1?: string | null;
}
