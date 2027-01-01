import type { Alcance } from './alcance.model';
import type { PerfilCompras } from './compras.model';
import type { EstadoEmpresa } from './tenant.model';
import type { TipoRol } from './roles.model';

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
  version?: number;
  subdominio?: string | null;
  estado?: EstadoEmpresa;
  suspensionSoloLectura?: boolean;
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
  // The server answers 409 when the company changed since this version.
  version?: number;
  // Absent keeps the value; empty removes it.
  subdominio?: string;
  suspensionSoloLectura?: boolean;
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
  version?: number;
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
  version?: number;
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
  alcance?: Alcance;
  nombre?: string | null;
  correo?: string | null;
  correoVerificado?: boolean;
  /** Exactly what `PUT /usuarios/{id}/roles` expects back. */
  roles?: RolAsignado[];
  mfaActivo?: boolean;
  ultimaSesionEn?: string | null;
}

export interface RolAsignado {
  id: number;
  codigo: string;
  nombre: string;
  tipo: TipoRol;
}

export interface CrearUsuarioRequest {
  usuario: string;
  clave: string;
  /** Omitted: every branch. */
  alcance?: Alcance;
  /** Omitted: the account can do nothing in the company. */
  roles?: number[];
}

export interface CambiarAlcanceRequest extends Alcance {
  /** null closes the sessions only when the change takes something away. */
  cerrarSesiones: boolean | null;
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
  'INICIO_SESION' | 'CIERRE_SESION' | 'CAMBIO_CLAVE' | 'BLOQUEO' | 'DESBLOQUEO' | 'SESIONES_CERRADAS'
  | 'RECUPERACION_SOLICITADA' | 'RECUPERACION' | 'RESTABLECIMIENTO_ASISTIDO'
  | 'MFA_ACTIVADO' | 'MFA_DESACTIVADO' | 'MFA_FALLO';

export type ResultadoAuditoria = 'EXITO' | 'FALLO';

export type MotivoAuditoria =
  'CLAVE' | 'CUENTA_BLOQUEADA' | 'CUENTA_INACTIVA' | 'CLAVE_REPETIDA' | 'EMPRESA' | 'MEMBRESIA' | 'CODIGO_MFA';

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

export type TipoEstablecimiento = '01' | '02' | '04' | '07' | '20';

export interface PuntoVenta {
  id: number;
  sucursalId: number;
  codigo: string;
  numero: number;
  nombre: string;
  codPuntoVenta: string;
  codPuntoVentaMH?: string;
  activo: boolean;
  version: number;
}

// Optional fields are absent, not null, in the responses.
export interface DatosSucursal {
  nombre: string;
  tipoEstablecimiento?: TipoEstablecimiento;
  codEstable: string;
  codEstableMH?: string;
  departamento?: string;
  municipio?: string;
  distrito?: string;
  complemento?: string;
  telefono?: string;
  correo?: string;
}

export interface Sucursal extends DatosSucursal {
  id: number;
  codigo: string;
  esCasaMatriz: boolean;
  activa: boolean;
  estado: 'ACTIVA' | 'DESACTIVANDO' | 'INACTIVA';
  tipoEstablecimiento: TipoEstablecimiento;
  codigosVerificados: boolean;
  version: number;
  puntosVenta: PuntoVenta[];
}

export interface DatosPuntoVenta {
  nombre?: string;
  codPuntoVenta?: string;
  codPuntoVentaMH?: string;
}

export interface CambioEstadoRequest {
  version: number;
  motivo?: string;
}

export type EntidadHistorial = 'EMPRESA' | 'MARCA' | 'APARIENCIA' | 'REGIONAL' | 'APROBACIONES' | 'SUCURSAL' | 'PUNTO_VENTA';
export type AccionHistorial = 'CREACION' | 'CAMBIO' | 'DESACTIVACION' | 'REACTIVACION';

export interface CambioCampo {
  campo: string;
  etiqueta: string;
  anterior?: string;
  nuevo?: string;
}

export interface HistorialItem {
  ocurridoEn: string;
  usuarioId?: number;
  usuario?: string;
  entidad: EntidadHistorial;
  entidadId: number;
  entidadNombre: string;
  accion: AccionHistorial;
  cambios: CambioCampo[];
}

export interface HistorialFiltros {
  entidad?: EntidadHistorial;
  entidadId?: number;
  usuarioId?: number;
  desde?: string;
  hasta?: string;
  pagina: number;
  tamanio: number;
}

export interface ConfiguracionRegional {
  moneda: string;
  zonaHoraria: string;
  idioma: string;
  formato: string;
  pais?: string;
  version: number;
}

export interface OpcionesRegionales {
  monedas: string[];
  zonasHorarias: string[];
  idiomas: string[];
  paises?: string[];
  formatos: string[];
}

export type EstadoAprovisionamiento = 'EN_CURSO' | 'COMPLETO' | 'CON_ERRORES';
export type CodigoPaso = 'ESTRUCTURA' | 'PREFERENCIAS' | 'ADMINISTRADOR' | 'BODEGA' | 'EMISOR'
  | 'PLAN_CUENTAS' | 'EJERCICIO' | 'POLITICA_COMPRAS';
export type EstadoPaso = 'PENDIENTE' | 'EN_CURSO' | 'COMPLETO' | 'FALLIDO' | 'MANUAL' | 'OMITIDO';

export interface PasoAprovisionamiento {
  paso: CodigoPaso;
  estado: EstadoPaso;
  intentos: number;
  resultado?: string;
  error?: string;
  motivo?: string;
  proximoIntento?: string;
  actualizadoEn: string;
}

export interface Aprovisionamiento {
  empresaId: number;
  codigo: string;
  razonSocial: string;
  estado: EstadoAprovisionamiento;
  administrador?: string;
  pasos: PasoAprovisionamiento[];
}

export interface CopiaEmpresa {
  empresaId: number;
  sucursales: boolean;
  regional: boolean;
  apariencia: boolean;
  aprobaciones: boolean;
}

export interface AltaEmpresaRequest {
  codigo: string;
  razonSocial: string;
  nombreComercial?: string;
  nit?: string;
  nrc?: string;
  giro?: string;
  direccion?: string;
  correo?: string;
  telefono?: string;
  subdominio?: string;
  suspensionSoloLectura?: boolean;
  aprovisionamiento: {
    administrador?: { usuario: string; correo?: string };
    bodegaPrincipal: { codigo: string; nombre: string };
    regional?: Omit<ConfiguracionRegional, 'version'>;
    planCuentas?: boolean;
    perfilCompras?: PerfilCompras;
    copiarDe?: CopiaEmpresa;
  };
}

export interface EnlaceActivacion {
  usuario: string;
  enlace: string;
  venceEn: string;
}

export interface EmpresaPlataforma {
  aprovisionamiento?: EstadoAprovisionamiento;
  id: number;
  codigo: string;
  razonSocial: string;
  nombreComercial?: string;
  activa: boolean;
  plataforma: boolean;
  version: number;
  estado?: EstadoEmpresa;
  subdominio?: string | null;
  creadaEn?: string;
  estadoDesde?: string | null;
}

export interface FichaEmpresa {
  id: number;
  codigo: string;
  razonSocial: string;
  nombreComercial?: string | null;
  nit?: string | null;
  nrc?: string | null;
  giro?: string | null;
  direccion?: string | null;
  telefono?: string | null;
  correo?: string | null;
  subdominio?: string | null;
  estado: EstadoEmpresa;
  motivoEstado?: string | null;
  estadoDesde?: string | null;
  suspensionSoloLectura: boolean;
  plataforma: boolean;
  version: number;
  creadaEn?: string | null;
  modificadaEn?: string | null;
  administradores?: { usuario: string; nombre?: string | null; correo?: string | null }[] | null;
  miembros?: number | null;
  aprovisionamiento?: Aprovisionamiento | null;
  cambiosDeEstado: HistorialItem[];
}

export interface PoliticaAprobaciones {
  adminSistemaExentoSegundaFirma: boolean;
  version: number;
}
