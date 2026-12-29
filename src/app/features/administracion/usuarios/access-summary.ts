import type { AccionCatalogo, Rol, RolDetalle, ServicioAcciones } from '@core/models';

const ADMINISTRATION = 'heredado_administracion';
const MODULE_ROLE = 'heredado_';
const ADMIN_SUFFIX = '_admin';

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

/**
 * The roles Accesos would apply: the chosen ones, one per module and, for an administrator,
 * the administration role and the administrator variant of each module.
 */
export function effectiveRoleIds(
  roles: readonly Rol[], chosen: readonly number[], modules: readonly string[], admin: boolean,
): number[] {
  const byCode = new Map(roles.map(r => [r.codigo, r.id] as const));
  const picked = roles.filter(r => chosen.includes(r.id));
  const isAdmin = admin || picked.some(r => r.codigo === ADMINISTRATION);
  const granted = new Set([
    ...modules,
    ...picked.filter(r => r.tipo === 'HEREDADO' && r.codigo !== ADMINISTRATION).map(r => r.codigo.slice(MODULE_ROLE.length)),
  ]);
  const codes = [
    ...[...granted].map(m => MODULE_ROLE + m),
    ...(isAdmin ? [ADMINISTRATION, ...[...granted].map(m => MODULE_ROLE + m + ADMIN_SUFFIX)] : []),
  ];
  const derived = codes.flatMap(code => byCode.get(code) ?? []);
  return [...new Set([...chosen, ...derived])].sort((a, b) => a - b);
}

/** Modules whose role the company cannot read, such as the platform ones. */
export function modulesWithoutDetail(roles: readonly Rol[], modules: readonly string[]): string[] {
  return modules.filter(m => !roles.some(r => r.codigo === MODULE_ROLE + m));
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
