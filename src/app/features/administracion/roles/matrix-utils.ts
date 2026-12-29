import type { AccionCatalogo, ServicioAcciones } from '@core/models';

export type ActionIndex = ReadonlyMap<string, AccionCatalogo>;

export function indexActions(catalog: readonly ServicioAcciones[]): ActionIndex {
  return new Map(catalog.flatMap(s => s.recursos.flatMap(r => r.acciones.map(a => [a.codigo, a] as const))));
}

/** The action and everything it needs, directly or not. */
export function closure(code: string, index: ActionIndex): string[] {
  const all = new Set<string>();
  const pending = [code];
  while (pending.length) {
    const current = pending.pop()!;
    if (all.has(current) || !index.has(current)) continue;
    all.add(current);
    pending.push(...index.get(current)!.dependeDe);
  }
  return [...all];
}

/** Checking adds what the action needs; unchecking removes what needs it. */
export function toggle(selected: ReadonlySet<string>, codes: readonly string[], on: boolean, index: ActionIndex): Set<string> {
  const next = new Set(selected);
  if (on) {
    codes.flatMap(code => closure(code, index)).forEach(code => next.add(code));
    return next;
  }
  const removed = new Set(codes);
  for (const code of selected) {
    if (closure(code, index).some(needed => removed.has(needed))) next.delete(code);
  }
  codes.forEach(code => next.delete(code));
  return next;
}

/** Why the actor cannot grant an action: it, or something it needs, is not theirs. */
export function missingDependency(code: string, held: ReadonlySet<string>, index: ActionIndex): string | null {
  return closure(code, index).find(needed => !held.has(needed)) ?? null;
}

export function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
