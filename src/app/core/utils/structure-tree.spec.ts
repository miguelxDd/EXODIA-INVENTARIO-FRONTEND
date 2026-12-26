import { NodoArbolResponse, NodoResponse } from '@core/models';
import { buildTreeNodes, findNode, initialExpansion, pathTo } from './structure-tree';

const node = (id: number, tipo: NodoResponse['tipo'], padreId: number | null = null): NodoResponse => ({
  id, bodegaId: 1, padreId, tipo, segmento: `S${id}`, codigo: `C${id}`, nombre: `N${id}`, codigoBarras: `B${id}`, orden: 0, activo: true, version: 0,
});

const tree: NodoArbolResponse[] = [{
  nodo: node(1, 'ZONA'), ubicaciones: 0,
  hijos: [{
    nodo: node(2, 'PASILLO', 1), ubicaciones: 0,
    hijos: [{ nodo: node(3, 'ESTANTE', 2), ubicaciones: 0, hijos: [{ nodo: node(4, 'NIVEL', 3), ubicaciones: 2, hijos: [] }] }],
  }],
}];

describe('structure tree', () => {
  it('finds the path from the root to a deep node', () => {
    expect(pathTo(tree, 4)).toEqual([1, 2, 3, 4]);
    expect(pathTo(tree, 99)).toEqual([]);
  });

  it('opens two levels and the ancestors of the selection', () => {
    expect([...initialExpansion(tree, null)].sort()).toEqual([1, 2]);
    expect([...initialExpansion(tree, 4)].sort()).toEqual([1, 2, 3]);
  });

  it('builds tree nodes keyed by id with leaf flags and expansion', () => {
    const [root] = buildTreeNodes(tree, new Set([1]));
    expect(root.key).toBe('1');
    expect(root.expanded).toBeTrue();
    expect(root.children![0].expanded).toBeFalse();
    expect(root.children![0].children![0].children![0].leaf).toBeTrue();
  });

  it('finds a node by id', () => {
    expect(findNode(tree, 3)?.codigo).toBe('C3');
    expect(findNode(tree, 9)).toBeNull();
  });
});
