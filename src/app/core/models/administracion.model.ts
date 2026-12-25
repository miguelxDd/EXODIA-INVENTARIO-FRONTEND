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

export interface InvitacionResponse {
  empresaId: number;
  codigo: string;
  expiraEn: string;
}
