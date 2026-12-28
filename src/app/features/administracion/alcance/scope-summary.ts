import { ADMINISTRACION_UI } from '@core/constants';
import type { Alcance, ScopeDimension } from '@core/models';
import { isOpenScope } from './scope-form';
import type { ScopeItem, ScopeStructure } from './scope-structure';

const UI = ADMINISTRACION_UI.USERS.SCOPE;
const list = new Intl.ListFormat('es', { type: 'conjunction' });

/** One line per branch, by name: «Sucursal 02: Bodega secundaria, Caja 03 y Caja 04». */
export function scopeSummary(scope: Alcance | undefined, structure: ScopeStructure | null): string[] {
  if (!scope || isOpenScope(scope)) return [UI.SUMMARY_ALL];
  if (!structure) return [UI.SUMMARY_RESTRICTED];
  const branches = structure.branches.filter(b =>
    scope.sucursales.modo === 'LISTA' ? scope.sucursales.ids.includes(b.id) : b.active);
  const part = (items: readonly ScopeItem[], dimension: ScopeDimension<string>, readable: boolean) => {
    const allowed = items.filter(i => !i.inactive && (dimension.modo !== 'LISTA' || dimension.ids.includes(i.id)));
    const every = dimension.modo !== 'LISTA' || (readable && allowed.length === items.filter(i => !i.inactive).length);
    return { every, names: allowed.map(i => i.name) };
  };
  const lines = branches.map(branch => {
    const warehouses = part(branch.warehouses, scope.bodegas, structure.warehousesAvailable);
    const registers = part(branch.registers, scope.puntosVenta, true);
    if (warehouses.every && registers.every) return `${branch.name}: ${UI.EVERYTHING}`;
    const names = [
      ...(warehouses.every ? [UI.EVERY_WAREHOUSE] : warehouses.names.length ? warehouses.names : [UI.NONE_WAREHOUSE]),
      ...(registers.every ? [UI.EVERY_REGISTER] : registers.names.length ? registers.names : [UI.NONE_REGISTER]),
    ];
    return `${branch.name}: ${list.format(names)}`;
  });
  return lines.length ? lines : [UI.SUMMARY_RESTRICTED];
}
