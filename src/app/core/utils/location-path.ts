import { SCOPE_TYPE_LABELS } from '@core/constants/reference.constants';
import { BodegaResponse, NodoArbolResponse, NodoResponse, ScopeType, UbicacionResponse } from '@core/models';

export interface PathSegment {
  readonly type: ScopeType;
  readonly id: number | null;
  readonly code: string;
  readonly name: string;
}

export const bodegaSegment = (b: BodegaResponse): PathSegment => ({ type: 'BODEGA', id: b.id, code: b.codigo, name: b.nombre });

// «Zona A» under the Zona chip reads «Zona A», not «Zona Zona A».
export function segmentName(segment: PathSegment): string {
  const label = SCOPE_TYPE_LABELS[segment.type];
  const name = segment.name || segment.code;
  return name.toLowerCase().startsWith(`${label.toLowerCase()} `) ? name.slice(label.length + 1) : name;
}

// Plain text form for option labels, where chips do not fit.
export function pathText(segments: readonly PathSegment[]): string {
  return segments.map(s => `${SCOPE_TYPE_LABELS[s.type]} ${segmentName(s)}`).join(' › ');
}

// The server writes its routes with codes («Zona Z01 · …»); the screens name the levels like the node picker does.
export function routeText(segments: readonly PathSegment[], serverRoute: string | null | undefined): string {
  const named = pathText(segments.filter(s => s.type !== 'BODEGA' && s.type !== 'UBICACION'));
  return named || (serverRoute?.split(' · ').slice(1).join(' › ') ?? '');
}

// Option label inside one bodega: path without the bodega, plus the printed code to search by.
export function locationOptionLabel(segments: readonly PathSegment[], code: string): string {
  return `${pathText(segments.filter(s => s.type !== 'BODEGA'))} (${code})`;
}

export const nodeSegment = (n: NodoResponse): PathSegment => ({ type: n.tipo, id: n.id, code: n.codigo, name: n.nombre || n.segmento });

// Maps every node id to its chain from the root, so one tree call resolves a whole page of rows.
export function nodeChains(tree: readonly NodoArbolResponse[]): ReadonlyMap<number, readonly PathSegment[]> {
  const chains = new Map<number, readonly PathSegment[]>();
  const walk = (items: readonly NodoArbolResponse[], parent: readonly PathSegment[]): void => {
    for (const item of items) {
      const chain = [...parent, nodeSegment(item.nodo)];
      chains.set(item.nodo.id, chain);
      walk(item.hijos, chain);
    }
  };
  walk(tree, []);
  return chains;
}

export function locationPath(
  location: UbicacionResponse,
  bodega: BodegaResponse | undefined,
  chains: ReadonlyMap<number, readonly PathSegment[]> | undefined,
): readonly PathSegment[] {
  const chain = location.nodoId == null ? undefined : chains?.get(location.nodoId);
  // Locations outside the structure only carry free text fields.
  const loose: PathSegment[] = chain ? [] : ([
    ['ZONA', location.zona], ['PASILLO', location.pasillo], ['ESTANTE', location.estante], ['NIVEL', location.nivel],
  ] as const).filter(([, value]) => !!value).map(([type, value]) => ({ type, id: null, code: value!, name: value! }));
  return [
    ...(bodega ? [bodegaSegment(bodega)] : []),
    ...(chain ?? loose),
    { type: 'UBICACION', id: location.id, code: location.codigo, name: location.nombre || location.codigo },
  ];
}
