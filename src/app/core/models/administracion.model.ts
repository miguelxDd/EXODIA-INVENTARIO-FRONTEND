export interface EmpresaResponse {
  id: number;
  codigo: string;
  razonSocial: string;
  nombreComercial: string | null;
  nit: string | null;
  nrc: string | null;
  giro: string | null;
  direccion: string | null;
  telefono: string | null;
  correo: string | null;
  prefijoGs1?: string | null;
  digitoExtensionSscc?: number | null;
  activo: boolean;
}

export interface EmpresaRequest {
  codigo: string;
  razonSocial: string;
  nombreComercial: string | null;
  nit: string | null;
  nrc: string | null;
  giro: string | null;
  direccion: string | null;
  telefono: string | null;
  correo: string | null;
  // Absent keeps the value; empty or null removes it.
  prefijoGs1?: string;
  digitoExtensionSscc?: number | null;
}

export interface MarcaResponse {
  id: number;
  empresaId: number;
  eslogan: string | null;
  colorPrimario: string | null;
  colorSecundario: string | null;
  web: string | null;
  telefono: string | null;
  correoSoporte: string | null;
  piePaginaDocumentos: string | null;
  terminosCondiciones: string | null;
  tieneLogo: boolean;
  tieneLogoReducido: boolean;
  logoUrl: string | null;
  logoReducidoUrl: string | null;
  logosPendientes: LogoPendiente[];
}

export type LogoRejectionReason =
  | 'TIPO_NO_PERMITIDO' | 'CONTENIDO_NO_COINCIDE' | 'SVG_CONTENIDO_ACTIVO'
  | 'IMAGEN_DANADA' | 'DIMENSIONES' | 'FORMATO_COLOR';

export interface LogoPendiente {
  tipo: LogoType;
  motivo: LogoRejectionReason;
  mensaje: string;
}

export interface LogoSubidoResponse extends MarcaResponse {
  tipoContenido: string;
  ancho?: number;
  alto?: number;
  tamano: number;
  advertencias: string[];
}

export interface MarcaRequest {
  eslogan: string | null;
  colorPrimario: string | null;
  colorSecundario: string | null;
  web: string | null;
  telefono: string | null;
  correoSoporte: string | null;
  piePaginaDocumentos: string | null;
  terminosCondiciones: string | null;
}

export interface PerfilDocumentoResponse {
  empresaId: number;
  razonSocial: string;
  nombreComercial: string | null;
  nit: string | null;
  nrc: string | null;
  giro: string | null;
  direccion: string | null;
  telefono: string | null;
  correo: string | null;
  eslogan: string | null;
  colorPrimario: string | null;
  colorSecundario: string | null;
  web: string | null;
  piePaginaDocumentos: string | null;
  tieneLogo: boolean;
  logoUrl: string | null;
}

export type LogoType = 'principal' | 'reducido';

export interface UsuarioResponse {
  usuarioId: number;
  empresaId: number;
  usuario: string;
  activo: boolean;
  administrador: boolean;
  modulos: string[];
}

export interface CrearUsuarioRequest {
  usuario: string;
  clave: string;
  administrador: boolean;
  modulos: string[];
}

export interface PermisosRequest {
  administrador: boolean;
  modulos: string[];
}

export interface RegistroRequest {
  empresaId: number;
  usuario: string;
  codigo: string;
  clave: string;
}

export interface AceptarInvitacionRequest {
  empresaId: number;
  codigo: string;
}

export interface InvitacionResponse {
  empresaId: number;
  codigo: string;
  expiraEn: string;
}

export type TipoAuditoria =
  'INICIO_SESION' | 'CIERRE_SESION' | 'CAMBIO_CLAVE' | 'BLOQUEO' | 'DESBLOQUEO' | 'SESIONES_CERRADAS';

export type ResultadoAuditoria = 'EXITO' | 'FALLO';

export type MotivoAuditoria =
  'CLAVE' | 'CUENTA_BLOQUEADA' | 'CUENTA_INACTIVA' | 'CLAVE_REPETIDA' | 'EMPRESA' | 'MEMBRESIA';

export interface AuditoriaAccesoResponse {
  id: number;
  tipo: TipoAuditoria;
  resultado: ResultadoAuditoria;
  motivo: string | null;
  motivoCodigo: MotivoAuditoria | null;
  usuarioId: number | null;
  usuarioNombre: string | null;
  usuarioEscrito: string | null;
  ip: string | null;
  agente: string | null;
  fecha: string;
}

export interface AuditoriaFiltros {
  usuarioId?: number;
  tipo?: TipoAuditoria;
  resultado?: ResultadoAuditoria;
  desde?: string;
  hasta?: string;
  pagina: number;
  tamano: number;
}

export interface AuditoriaPagina {
  contenido: AuditoriaAccesoResponse[];
  pagina: number;
  tamano: number;
  total: number;
}
