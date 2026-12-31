import { CategoriaResponse } from '@core/models';
import { branchOf } from './categorias-page.component';

const category = (id: number, padreId: number | null): CategoriaResponse =>
  ({ id, padreId, codigo: `C${id}`, nombre: `C${id}`, ruta: `C${id}`, nivel: 1, activo: true, version: 0 });

describe('branchOf', () => {
  it('returns the category with all its descendants', () => {
    const all = [category(3, 2), category(1, null), category(2, 1), category(4, null)];
    expect([...branchOf(all, 1)].sort()).toEqual([1, 2, 3]);
    expect([...branchOf(all, 4)]).toEqual([4]);
  });
});
