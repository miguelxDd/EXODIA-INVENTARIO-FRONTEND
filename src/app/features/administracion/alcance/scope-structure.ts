import { Observable, catchError, forkJoin, map, of } from 'rxjs';
import type { BodegaOpcion, BodegaResponse, Sucursal } from '@core/models';
import type { BodegaService, EstructuraEmpresaService } from '@core/services';

export interface ScopeItem {
  id: number;
  code: string;
  name: string;
  inactive?: boolean;
  unassigned?: boolean;
}

export interface ScopeBranch {
  id: number;
  code: string;
  name: string;
  main: boolean;
  active: boolean;
  warehouses: ScopeItem[];
  registers: ScopeItem[];
}

export interface ScopeStructure {
  branches: ScopeBranch[];
  /** false: the warehouses or their branch cannot be read, so none can be chosen one by one. */
  warehousesAvailable: boolean;
}

export function buildStructure(sucursales: readonly Sucursal[], bodegas: readonly BodegaResponse[] | null): ScopeStructure {
  const known = bodegas?.every(b => b.sucursal && (!b.sucursal.asignada || b.sucursal.id != null)) ? bodegas : null;
  const main = sucursales.find(s => s.esCasaMatriz)?.id;
  const branches = sucursales.map(sucursal => ({
    id: sucursal.id,
    code: sucursal.codigo,
    name: sucursal.nombre,
    main: sucursal.esCasaMatriz,
    active: sucursal.activa,
    warehouses: (known ?? [])
      .filter(b => (b.sucursal!.asignada ? b.sucursal!.id : main) === sucursal.id)
      .map(b => ({ id: b.id, code: b.codigo, name: b.nombre, unassigned: !b.sucursal!.asignada })),
    registers: sucursal.puntosVenta.map(p => ({ id: p.id, code: p.codigo, name: p.nombre, inactive: !p.activo })),
  }));
  return { branches, warehousesAvailable: known !== null };
}

// The options name the effective branch; without one the warehouse counts as the head office.
function asWarehouse({ id, codigo, nombre, sucursalId }: BodegaOpcion): BodegaResponse {
  return {
    id, codigo, nombre,
    sucursal: sucursalId === null ? { asignada: false } : { id: sucursalId, asignada: true },
  };
}

/** The one place that reads warehouses for the scope editor. */
export function loadScopeStructure(estructura: EstructuraEmpresaService, bodegas: BodegaService): Observable<ScopeStructure> {
  return forkJoin({
    sucursales: estructura.list(true),
    bodegas: bodegas.opcionesParaAlcance().pipe(map(list => list.map(asWarehouse)), catchError(() => of(null))),
  }).pipe(map(result => buildStructure(result.sucursales, result.bodegas)));
}
