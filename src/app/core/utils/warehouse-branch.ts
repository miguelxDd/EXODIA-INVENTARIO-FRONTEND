import { ALMACENES_UI } from '@core/constants';
import { BodegaResponse, SucursalBodega } from '@core/models';

/** Branch name of a warehouse as the user reads it; never the id. */
export function warehouseBranchName(branch: SucursalBodega | undefined): string {
  const ui = ALMACENES_UI.BODEGAS.BRANCH;
  if (!branch) return ui.UNKNOWN;
  if (!branch.asignada) return ui.UNASSIGNED;
  return branch.nombre ?? ui.UNKNOWN;
}

/** Options for warehouse selects. The branch is added only when the warehouses span more than one. */
export function warehouseOptions(warehouses: readonly BodegaResponse[]): { id: number; label: string }[] {
  const severalBranches = new Set(warehouses.map(w => w.sucursal?.id).filter(id => id != null)).size > 1;
  return warehouses.map(w => {
    const label = `${w.codigo} · ${w.nombre}`;
    return { id: w.id, label: severalBranches ? `${label} (${warehouseBranchName(w.sucursal)})` : label };
  });
}
