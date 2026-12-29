import type { Sucursal } from '@core/models/administracion.model';
import type { Alcance } from '@core/models/alcance.model';
import type { BodegaOpcion } from '@core/models/bodega.model';

/** The branches the member reaches, each with only the registers they reach. No scope means everything. */
export function allowedBranches(branches: readonly Sucursal[], scope: Alcance | null): Sucursal[] {
  const branchIds = scope?.sucursales.modo === 'LISTA' ? scope.sucursales.ids : null;
  const registerIds = scope?.puntosVenta.modo === 'LISTA' ? scope.puntosVenta.ids : null;
  return branches
    .filter(branch => !branchIds || branchIds.includes(branch.id))
    .map(branch => registerIds
      ? { ...branch, puntosVenta: branch.puntosVenta.filter(register => registerIds.includes(register.id)) }
      : branch);
}

/** A warehouse whose branch is unknown is kept: the server has the last word. */
export function allowedWarehouses(
  warehouses: readonly BodegaOpcion[], scope: Alcance | null, branchId: number | null,
): BodegaOpcion[] {
  const own = scope?.bodegas.modo === 'LISTA' ? scope.bodegas.ids : null;
  const branchIds = !own && scope?.sucursales.modo === 'LISTA' ? scope.sucursales.ids : null;
  return warehouses.filter(warehouse => {
    if (own && !own.includes(warehouse.id)) return false;
    const branch = warehouse.sucursalId;
    return branch === null || (!branchIds || branchIds.includes(branch)) && (branchId === null || branch === branchId);
  });
}

/** Whether the member reaches the whole company; the active branch does not count. */
export function hasCompanyScope(scope: Alcance | null | undefined): boolean {
  return !scope || scope.sucursales.modo === 'TODAS' && scope.bodegas.modo === 'SUCURSALES';
}

/** The branch a new document starts on: the active one, else the head office; null when the user must choose. */
export function proposedBranch(allowed: readonly Sucursal[], activeId: number | null): number | null {
  return (allowed.find(branch => branch.id === activeId) ?? allowed.find(branch => branch.esCasaMatriz))?.id ?? null;
}
