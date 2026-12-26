import { NodeType } from '@core/models';

// Mirrors the server default rule to offer only valid types; the server answer (INV-004) stays authoritative.
const CHILD_TYPES: Readonly<Record<NodeType | 'ROOT', readonly NodeType[]>> = {
  ROOT: ['ZONA', 'PASILLO'],
  ZONA: ['PASILLO', 'ESTANTE'],
  PASILLO: ['ESTANTE'],
  ESTANTE: ['NIVEL'],
  NIVEL: [],
};

export const MAX_GENERATION_LEVELS = 4;

export function allowedChildTypes(parent: NodeType | null): readonly NodeType[] {
  return CHILD_TYPES[parent ?? 'ROOT'];
}

export function isAllowedChild(parent: NodeType | null, child: NodeType): boolean {
  return allowedChildTypes(parent).includes(child);
}

// Checks a generation plan top-down: each level must be a valid child of the previous one.
export function isValidLevelChain(parent: NodeType | null, levels: readonly NodeType[]): boolean {
  let current = parent;
  for (const level of levels) {
    if (!isAllowedChild(current, level)) return false;
    current = level;
  }
  return true;
}

// First valid type that can follow `previous`, used to prefill a new level.
export function defaultChildType(previous: NodeType | null): NodeType | null {
  return allowedChildTypes(previous)[0] ?? null;
}
