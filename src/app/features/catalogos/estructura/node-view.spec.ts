import { NodoResponse, ScopeSheet, UbicacionResponse } from '@core/models';
import { PathSegment } from '@core/utils/location-path';
import { nodeIdentity, relativeRoute, stockByLocation } from './node-view';

describe('structure node view', () => {
  const node = (values: Partial<NodoResponse>) => ({
    id: 5, bodegaId: 1, tipo: 'ESTANTE', segmento: 'E01', codigo: 'Z01-P01-E01', nombre: 'E01', ...values,
  }) as NodoResponse;

  it('shows the name only when it adds something to the segment', () => {
    expect(nodeIdentity(node({}))).toEqual({ title: 'Estante E01', name: null });
    expect(nodeIdentity(node({ tipo: 'NIVEL', segmento: 'N01', nombre: 'Nivel 1 A' }))).toEqual({ title: 'Nivel N01', name: 'Nivel 1 A' });
  });

  it('describes a location relative to the node being shown', () => {
    const path: PathSegment[] = [
      { type: 'ESTANTE', id: 5, code: 'Z01-P01-E01', name: 'E01' },
      { type: 'NIVEL', id: 7, code: 'Z01-P01-E01-N01', name: 'Nivel 1 A' },
      { type: 'UBICACION', id: 2, code: 'Z01-P01-E01-N01-01', name: 'Z01-P01-E01-N01-01' },
    ];
    const location = { id: 2, codigo: 'Z01-P01-E01-N01-01' } as UbicacionResponse;

    expect(relativeRoute(location, path, node({}))).toBe('Nivel N01 › 01');
    expect(relativeRoute(location, [], node({}))).toBe('Z01-P01-E01-N01-01');
  });

  it('counts containers and distinct products per location only with the full list', () => {
    const containers = [{ ubicacionId: 2, productoId: 1 }, { ubicacionId: 2, productoId: 1 }, { ubicacionId: 2, productoId: 3 }];
    const sheet = (total: number) => ({ contenedores: { contenido: containers, totalElementos: total } }) as unknown as ScopeSheet;

    expect(stockByLocation(sheet(3))?.get(2)).toEqual({ containers: 3, products: 2 });
    expect(stockByLocation(sheet(500))).toBeNull();
  });
});
