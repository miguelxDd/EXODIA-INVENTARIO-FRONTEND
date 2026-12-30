export type TipoRol = 'SISTEMA' | 'EMPRESA';

export interface AccionCatalogo {
  codigo: string;
  nombre: string;
  descripcion?: string;
  tipo: string;
  riesgo: 'BAJO' | 'MEDIO' | 'ALTO';
  alcance: string;
  dependeDe: string[];
}

export interface RecursoCatalogo {
  codigo: string;
  nombre: string;
  acciones: AccionCatalogo[];
}

export interface ServicioAcciones {
  servicio: string;
  nombre?: string;
  /** false: the service declares no actions and is only granted by module. */
  porAccion: boolean;
  recursos: RecursoCatalogo[];
}

export interface Rol {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  tipo: TipoRol;
  copiadoDe: number | null;
  acciones: number;
  usuarios: number;
  version: number;
  activo: boolean;
  asignable: boolean;
  modificadoEn: string | null;
}

export interface RolDetalle extends Rol {
  permisos: string[];
}

export interface CrearRolRequest {
  nombre: string;
  descripcion: string | null;
  acciones: string[];
  copiarDe?: number;
}

export interface ActualizarRolRequest {
  nombre: string;
  descripcion: string | null;
  acciones: string[];
  cerrarSesiones: boolean | null;
}

export interface SimulacionRol {
  agregadas: string[];
  quitadas: string[];
  usuariosAfectados: number;
  sesionesQueSeCerraran: number;
  noConcedibles: string[];
}

export interface AccionEfectiva {
  accion: string;
  nombre: string;
  servicio: string | null;
  roles: number[];
  /** Set when the person also has it on its own, outside the roles. */
  adicional?: PermisoAdicional;
}

export interface PermisoAdicional {
  motivo: string;
  venceEn: string | null;
  asignadoPor: number;
  asignadoEn: string;
}

export interface PermisoAdicionalRequest {
  accion: string;
  motivo: string;
  venceEn: string | null;
}

export interface SimulacionUsuario {
  acciones: AccionEfectiva[];
  agregadas: string[];
  quitadas: string[];
  noConcedibles: string[];
  sesionesQueSeCerraran: number;
  permitido: boolean;
  motivo: string | null;
}

export interface UsuarioDeRol {
  usuarioId: number;
  usuario: string;
  nombre: string | null;
}

export type AccionCambio =
  'ROL_CREADO' | 'ROL_EDITADO' | 'ROL_ELIMINADO' | 'ROL_REACTIVADO' | 'ROLES_ASIGNADOS' | 'ALCANCE_CAMBIADO' | 'ALCANCE'
  | 'POLITICA_CAMBIADA' | 'PERMISOS' | 'ACTIVAR' | 'DESACTIVAR' | 'CERRAR_SESIONES' | 'CREAR' | 'REGISTRO_INVITACION'
  | 'VINCULAR' | 'RESTABLECIMIENTO' | 'PERMISO_ADICIONAL_CONCEDIDO' | 'PERMISO_ADICIONAL_RETIRADO'
  | 'PERMISO_ADICIONAL_VENCIDO';

export interface CambioPermiso {
  id: number;
  fecha: string;
  actor: { id: number; usuario: string | null } | null;
  usuario: { id: number; usuario: string | null } | null;
  rol: { id: number; nombre: string | null } | null;
  accion: AccionCambio;
  detalle: Record<string, unknown>;
  ip: string | null;
}

export interface CambiosFiltros {
  usuarioId?: number;
  rolId?: number;
  accion?: AccionCambio;
  desde?: string;
  hasta?: string;
  pagina: number;
  tamano: number;
}

export interface CambiosPagina {
  contenido: CambioPermiso[];
  pagina: number;
  tamano: number;
  total: number;
}
