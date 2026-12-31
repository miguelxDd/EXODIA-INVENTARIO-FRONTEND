import { CuentaContable } from '@core/models';

export interface FilaPlan {
  cuenta: CuentaContable;
  nivel: number;
}

/** Depth-first by code; an account whose parent is missing hangs from the root. */
export function flattenPlan(cuentas: readonly CuentaContable[]): FilaPlan[] {
  const ids = new Set(cuentas.map(c => c.id));
  const children = new Map<number | null, CuentaContable[]>();
  for (const cuenta of [...cuentas].sort((a, b) => a.codigo.localeCompare(b.codigo))) {
    const parent = cuenta.padreId !== null && ids.has(cuenta.padreId) ? cuenta.padreId : null;
    children.set(parent, [...(children.get(parent) ?? []), cuenta]);
  }
  const walk = (parent: number | null, nivel: number): FilaPlan[] =>
    (children.get(parent) ?? []).flatMap(cuenta => [{ cuenta, nivel }, ...walk(cuenta.id, nivel + 1)]);
  return walk(null, 0);
}

export const accountLabel = (c: { codigo: string; nombre: string }): string => `${c.codigo} · ${c.nombre}`;
