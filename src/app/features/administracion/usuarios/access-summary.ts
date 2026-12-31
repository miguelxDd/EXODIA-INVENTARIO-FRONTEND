import type { AccionCatalogo, RolAsignado, RolDetalle, ServicioAcciones, TipoRol, UsuarioResponse } from '@core/models';

const ADMINISTRATOR_ROLES: readonly string[] = ['administrador', 'administracion'];

export const isAdministrator = (user: Pick<UsuarioResponse, 'roles'>): boolean =>
  !!user.roles?.some(role => ADMINISTRATOR_ROLES.includes(role.codigo));

export interface RoleChip {
  id: number;
  label: string;
  administrator: boolean;
}

/** Administrator roles first; roles that share a name also say where they come from. */
export function roleChips(roles: readonly RolAsignado[], types: Readonly<Record<TipoRol, string>>): RoleChip[] {
  return roles
    .map(role => ({
      id: role.id,
      label: roles.some(other => other.id !== role.id && other.nombre === role.nombre) ? `${role.nombre} · ${types[role.tipo]}` : role.nombre,
      administrator: ADMINISTRATOR_ROLES.includes(role.codigo),
    }))
    .sort((a, b) => Number(b.administrator) - Number(a.administrator));
}

export interface AccessAction {
  code: string;
  name: string;
  high: boolean;
  scope: AccionCatalogo['alcance'];
}

export interface AccessGroup {
  service: string;
  actions: AccessAction[];
  high: number;
}

export function accessGroups(
  details: readonly RolDetalle[], catalog: readonly ServicioAcciones[],
): AccessGroup[] {
  const held = new Set(details.flatMap(d => d.permisos));
  return catalog
    .map(service => {
      const actions = service.recursos
        .flatMap(resource => resource.acciones)
        .filter(a => held.has(a.codigo))
        .map(a => ({ code: a.codigo, name: a.nombre, high: a.riesgo === 'ALTO', scope: a.alcance }))
        .sort((a, b) => Number(b.high) - Number(a.high) || a.name.localeCompare(b.name, 'es'));
      return { service: service.nombre ?? service.servicio, actions, high: actions.filter(a => a.high).length };
    })
    .filter(group => group.actions.length)
    .sort((a, b) => a.service.localeCompare(b.service, 'es'));
}
