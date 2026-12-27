import { Scope } from '@core/models';
import { childTitle, parseScope, scopePath } from './scope-view';

describe('scope view', () => {
  it('reads a shareable scope from the address', () => {
    expect(parseScope('ESTANTE', '12')).toEqual({ tipo: 'ESTANTE', id: 12 });
  });

  it('ignores an unknown type or a broken id', () => {
    expect(parseScope('RACK', '1')).toBeNull();
    expect(parseScope('ZONA', 'abc')).toBeNull();
    expect(parseScope(null, null)).toBeNull();
  });

  it('closes the path with the scope itself', () => {
    const scope: Scope = {
      tipo: 'ZONA', id: 2, codigo: 'Z01', nombre: 'Zona A', ruta: [{ tipo: 'BODEGA', id: 1, codigo: 'BC', nombre: 'Bodega Central' }],
    };

    expect(scopePath(scope).map(s => s.name)).toEqual(['Bodega Central', 'Zona A']);
  });

  it('does not repeat the level name', () => {
    expect(childTitle({ tipo: 'ZONA', id: 2, codigo: 'Z01', nombre: 'Zona A', contenedores: 0, productos: 0, saldo: 0 })).toBe('Zona A');
    expect(childTitle({ tipo: 'ESTANTE', id: 3, codigo: 'Z01-E03', nombre: '3', contenedores: 0, productos: 0, saldo: 0 })).toBe('Estante 3');
  });
});
