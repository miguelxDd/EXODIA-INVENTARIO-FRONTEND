export interface CuentaResponse {
  usuario: string;
  nombre: string | null;
  correo: string | null;
  correoVerificado: boolean;
  correoPendiente: string | null;
  mfaActivo: boolean;
  codigosRecuperacionRestantes: number;
}

export interface EnrolamientoMfaResponse {
  secreto: string;
  uri: string;
  /** SVG document. */
  qr: string;
}

export interface SesionAbiertaResponse {
  id: string;
  actual: boolean;
  empresaId: number;
  nombreEmpresa: string | null;
  dispositivo: string | null;
  ip: string | null;
  metodo: string | null;
  creadaEn: string;
  ultimoUsoEn: string | null;
  expiraEn: string;
}

export interface EnlaceRestablecimientoResponse {
  enlace: string;
  venceEn: string;
}

export type RevocacionPolitica = 'AL_RESTRINGIR' | 'EN_CALIENTE';

export type ExigenciaMfaPolitica = 'NINGUNO' | 'PRIVILEGIADOS' | 'TODOS';

export interface PoliticaRequest {
  mfa: ExigenciaMfaPolitica;
  mfaGraciaDias: number;
  duracionSesionMinutos: number | null;
  /** Omitted: the server keeps the current one. */
  revocacion?: RevocacionPolitica;
  /** Whether the company is entered from another one without typing the password again. */
  cambioSinClave?: boolean;
}

export interface PoliticaResponse extends PoliticaRequest {
  version: number;
}

/** Second factor of a sign-in: exactly one of the two. */
export type FactorMfa = { codigo: string } | { codigoRecuperacion: string };

export interface ActivacionPendiente {
  usuario: string;
  empresa: string;
  cuentaNueva: boolean;
  venceEn: string;
}
