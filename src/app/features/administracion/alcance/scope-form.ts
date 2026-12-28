import { AbstractControl, FormControl, FormGroup, FormRecord, ValidationErrors } from '@angular/forms';
import { ADMINISTRACION_UI } from '@core/constants';
import type { Alcance, ScopeDimension } from '@core/models';
import type { ScopeBranch, ScopeItem, ScopeStructure } from './scope-structure';

const UI = ADMINISTRACION_UI.USERS.SCOPE;
const MAX_IDS = 100;
const nonNull = { nonNullable: true } as const;

export type BranchGroup = FormGroup<{
  selected: FormControl<boolean>;
  full: FormControl<boolean>;
  warehouses: FormControl<number[]>;
  registers: FormControl<number[]>;
}>;

export type ScopeForm = FormGroup<{
  mode: FormControl<'TODAS' | 'LISTA'>;
  branches: FormRecord<BranchGroup>;
}>;

export const openScope = (): Alcance => ({
  sucursales: { modo: 'TODAS', ids: [] },
  bodegas: { modo: 'SUCURSALES', ids: [] },
  puntosVenta: { modo: 'SUCURSALES', ids: [] },
});

export function isOpenScope(scope: Alcance | undefined): boolean {
  return !scope || (scope.sucursales.modo === 'TODAS' && scope.bodegas.modo !== 'LISTA' && scope.puntosVenta.modo !== 'LISTA');
}

/** Branches worth offering: the active ones and those the member already has. */
export function offeredBranches(structure: ScopeStructure, scope: Alcance | undefined): ScopeBranch[] {
  const held = new Set(scope?.sucursales.ids);
  const heldRegisters = new Set(scope?.puntosVenta.ids);
  return structure.branches
    .filter(branch => branch.active || held.has(branch.id))
    .map(branch => ({ ...branch, registers: branch.registers.filter(r => !r.inactive || heldRegisters.has(r.id)) }));
}

export function buildScopeForm(structure: ScopeStructure, scope: Alcance = openScope()): ScopeForm {
  const open = isOpenScope(scope);
  const branches = new FormRecord<BranchGroup>({});
  for (const branch of offeredBranches(structure, scope)) {
    const warehouses = held(branch.warehouses, scope.bodegas);
    const registers = held(branch.registers, scope.puntosVenta);
    const selected = scope.sucursales.modo === 'LISTA' ? scope.sucursales.ids.includes(branch.id) : !open;
    branches.addControl(String(branch.id), new FormGroup({
      selected: new FormControl(selected, nonNull),
      full: new FormControl(!selected
        || (warehouses.length === branch.warehouses.length && registers.length === branch.registers.length), nonNull),
      warehouses: new FormControl(warehouses, nonNull),
      registers: new FormControl(registers, nonNull),
    }));
  }
  const form: ScopeForm = new FormGroup({
    mode: new FormControl<'TODAS' | 'LISTA'>(open ? 'TODAS' : 'LISTA', nonNull),
    branches,
  });
  form.addValidators((control: AbstractControl): ValidationErrors | null => {
    const problem = scopeProblem(control as ScopeForm, structure, scope);
    return problem ? { scope: problem } : null;
  });
  form.updateValueAndValidity();
  return form;
}

function held(items: readonly ScopeItem[], dimension: ScopeDimension<string>): number[] {
  return items.map(i => i.id).filter(id => dimension.modo !== 'LISTA' || dimension.ids.includes(id));
}

interface Choice {
  branch: ScopeBranch;
  warehouses: number[];
  registers: number[];
  partial: boolean;
}

function choices(form: ScopeForm, structure: ScopeStructure, original: Alcance): Choice[] {
  return offeredBranches(structure, original).flatMap(branch => {
    const value = form.controls.branches.controls[String(branch.id)]?.getRawValue();
    if (!value?.selected) return [];
    const pick = (items: readonly ScopeItem[], ids: number[]) =>
      items.map(i => i.id).filter(id => value.full || ids.includes(id));
    return [{
      branch,
      partial: !value.full,
      warehouses: pick(branch.warehouses, value.warehouses),
      registers: pick(branch.registers, value.registers),
    }];
  });
}

export function scopeFromForm(form: ScopeForm, structure: ScopeStructure, original: Alcance = openScope()): Alcance {
  if (form.controls.mode.value === 'TODAS') return openScope();
  const chosen = choices(form, structure, original);
  const listed = structure.branches;
  // Ids this screen cannot show (inactive or unreadable) stay as they were.
  const unknown = (ids: number[], all: number[]) => ids.filter(id => !all.includes(id));
  const dimension = (key: 'warehouses' | 'registers', previous: ScopeDimension<'SUCURSALES' | 'LISTA'>) => {
    const restricted = chosen.some(c => c.partial && c[key].length < c.branch[key].length);
    if (!restricted) return { modo: 'SUCURSALES' as const, ids: [] };
    const all = listed.flatMap(b => b[key].map(i => i.id));
    return { modo: 'LISTA' as const, ids: sorted([...chosen.flatMap(c => c[key]), ...unknown(previous.ids, all)]) };
  };
  return {
    sucursales: {
      modo: 'LISTA',
      ids: sorted([...chosen.map(c => c.branch.id), ...unknown(original.sucursales.ids, listed.map(b => b.id))]),
    },
    bodegas: dimension('warehouses', original.bodegas),
    puntosVenta: dimension('registers', original.puntosVenta),
  };
}

export function scopeProblem(form: ScopeForm, structure: ScopeStructure, original: Alcance = openScope()): string | null {
  if (!structure.warehousesAvailable && original.bodegas.modo === 'LISTA') return UI.WAREHOUSES_BLOCKED;
  if (form.controls.mode.value === 'TODAS') return null;
  const chosen = choices(form, structure, original);
  if (!chosen.length) return UI.NEEDS_BRANCH;
  const empty = chosen.find(c => c.partial && !c.warehouses.length && !c.registers.length);
  if (empty) return UI.NEEDS_ITEM(empty.branch.name);
  const scope = scopeFromForm(form, structure, original);
  if (scope.bodegas.modo === 'LISTA' && !scope.bodegas.ids.length) return UI.NEEDS_WAREHOUSE;
  if (scope.puntosVenta.modo === 'LISTA' && !scope.puntosVenta.ids.length) return UI.NEEDS_REGISTER;
  return [scope.sucursales, scope.bodegas, scope.puntosVenta].some(d => d.ids.length > MAX_IDS) ? UI.TOO_MANY : null;
}

/** Whether something reachable before stops being so; the same rule Accesos applies. */
export function restricts(before: Alcance, after: Alcance): boolean {
  const lost = (a: ScopeDimension<string>, b: ScopeDimension<string>) =>
    b.modo === 'LISTA' && (a.modo !== 'LISTA' || a.ids.some(id => !b.ids.includes(id)));
  return lost(before.sucursales, after.sucursales) || lost(before.bodegas, after.bodegas)
    || lost(before.puntosVenta, after.puntosVenta);
}

export function sameScope(a: Alcance, b: Alcance): boolean {
  const key = (s: Alcance) => [s.sucursales, s.bodegas, s.puntosVenta]
    .map(d => `${d.modo}:${sorted(d.ids).join(',')}`).join('|');
  return key(a) === key(b);
}

const sorted = (ids: readonly number[]) => [...new Set(ids)].sort((x, y) => x - y);
