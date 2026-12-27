import { TreeNode } from 'primeng/api';
import { STRUCTURE_TYPE_LABELS, STRUCTURE_TYPE_SEVERITY } from '@core/constants';
import { nodeSegment, segmentName } from './location-path';
import { NodoArbolResponse, NodoResponse } from '@core/models';

export interface StructureRow {
  readonly node: NodoResponse;
  readonly name: string;
  readonly locations: number;
  readonly typeLabel: string;
  readonly typeSeverity: 'info' | 'success' | 'warn' | 'secondary';
}

export type StructureTreeNode = TreeNode<StructureRow>;

const subtreeLocations = (item: NodoArbolResponse): number =>
  item.hijos.reduce((total, child) => total + subtreeLocations(child), item.ubicaciones);

export function buildTreeNodes(items: readonly NodoArbolResponse[], expanded: ReadonlySet<number>): StructureTreeNode[] {
  return items.map(item => ({
    key: String(item.nodo.id),
    data: {
      node: item.nodo,
      name: segmentName(nodeSegment(item.nodo)),
      locations: subtreeLocations(item),
      typeLabel: STRUCTURE_TYPE_LABELS[item.nodo.tipo],
      typeSeverity: STRUCTURE_TYPE_SEVERITY[item.nodo.tipo],
    },
    expanded: expanded.has(item.nodo.id),
    children: buildTreeNodes(item.hijos, expanded),
    leaf: item.hijos.length === 0,
  }));
}

// Ids from the root down to `id`, or an empty list when the node is not in the tree.
export function pathTo(items: readonly NodoArbolResponse[], id: number): number[] {
  for (const item of items) {
    if (item.nodo.id === id) return [id];
    const below = pathTo(item.hijos, id);
    if (below.length) return [item.nodo.id, ...below];
  }
  return [];
}

// Opens the first levels plus the path to the selected node, so a big tree starts compact.
export function initialExpansion(items: readonly NodoArbolResponse[], selectedId: number | null, depth = 2): Set<number> {
  const open = new Set<number>();
  const walk = (nodes: readonly NodoArbolResponse[], level: number): void => {
    for (const item of nodes) {
      if (level < depth) open.add(item.nodo.id);
      walk(item.hijos, level + 1);
    }
  };
  walk(items, 0);
  if (selectedId) pathTo(items, selectedId).slice(0, -1).forEach(id => open.add(id));
  return open;
}

export function findNode(items: readonly NodoArbolResponse[], id: number): NodoResponse | null {
  for (const item of items) {
    if (item.nodo.id === id) return item.nodo;
    const found = findNode(item.hijos, id);
    if (found) return found;
  }
  return null;
}

export function flattenNodes(items: readonly NodoArbolResponse[], depth = 0): { node: NodoResponse; depth: number }[] {
  return items.flatMap(item => [{ node: item.nodo, depth }, ...flattenNodes(item.hijos, depth + 1)]);
}

export function findTreeNode(nodes: readonly StructureTreeNode[], id: number): StructureTreeNode | null {
  for (const node of nodes) {
    if (node.key === String(id)) return node;
    const found = findTreeNode(node.children ?? [], id);
    if (found) return found;
  }
  return null;
}
