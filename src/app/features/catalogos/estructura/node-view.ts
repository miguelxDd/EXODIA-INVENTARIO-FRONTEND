import { SCOPE_TYPE_LABELS } from '@core/constants';
import { NodoResponse, ScopeSheet, UbicacionResponse } from '@core/models';
import { PathSegment } from '@core/utils/location-path';

export interface NodeIdentity {
  readonly title: string;
  readonly name: string | null;
}

// The name is only worth a line when it says something the segment does not.
export function nodeIdentity(node: NodoResponse): NodeIdentity {
  const name = node.nombre?.trim();
  const redundant = !name || [node.segmento, node.codigo].some(code => code.toLowerCase() === name.toLowerCase());
  return { title: `${SCOPE_TYPE_LABELS[node.tipo]} ${node.segmento}`, name: redundant ? null : name };
}

const suffix = (code: string, parent: string): string => (code.startsWith(`${parent}-`) ? code.slice(parent.length + 1) : code);

// Route from the node being shown down to the location: «Nivel N01 › 01».
export function relativeRoute(location: UbicacionResponse, path: readonly PathSegment[], node: NodoResponse): string {
  const from = path.findIndex(s => s.type === node.tipo && s.id === node.id);
  const below = from < 0 ? [] : path.slice(from + 1).filter(s => s.type !== 'UBICACION');
  const parent = from < 0 ? undefined : (below.at(-1) ?? path[from]).code;
  const chain = from < 0 ? [] : [path[from], ...below];
  const levels = chain.slice(1).map((s, i) => `${SCOPE_TYPE_LABELS[s.type]} ${suffix(s.code, chain[i].code)}`);
  return [...levels, parent ? suffix(location.codigo, parent) : location.codigo].join(' › ');
}

export interface LocationStock {
  readonly containers: number;
  readonly products: number;
}

// Null when the sheet brought only part of the containers: a partial count would be wrong.
export function stockByLocation(sheet: ScopeSheet): ReadonlyMap<number, LocationStock> | null {
  const { contenido, totalElementos } = sheet.contenedores;
  if (contenido.length < totalElementos) return null;
  const groups = new Map<number, { containers: number; products: Set<number> }>();
  for (const container of contenido) {
    if (container.ubicacionId == null) continue;
    const group = groups.get(container.ubicacionId) ?? { containers: 0, products: new Set<number>() };
    group.containers++;
    group.products.add(container.productoId);
    groups.set(container.ubicacionId, group);
  }
  return new Map([...groups].map(([id, g]) => [id, { containers: g.containers, products: g.products.size }]));
}
