import type { AccionCatalogo, RolDetalle, ServicioAcciones, UsuarioResponse } from '@core/models';

// The inherited one is what the previous administrators hold.
const ADMINISTRATOR_ROLES: readonly string[] = ['administrador', 'heredado_administracion'];

export const isAdministrator = (user: Pick<UsuarioResponse, 'roles'>): boolean =>
  !!user.roles?.some(role => ADMINISTRATOR_ROLES.includes(role.codigo));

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
