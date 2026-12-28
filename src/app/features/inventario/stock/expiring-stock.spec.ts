import { ContenedorStockResponse } from '@core/models';
import { expiringPage } from './expiring-stock';

describe('expiringPage', () => {
  const rows = [1, 2, 3].map(id => ({ contenedorId: id, productoId: id === 3 ? 9 : 5, numeroLote: `L${id}` }) as ContenedorStockResponse);

  it('should apply the screen filters the expiry query does not take', () => {
    const page = expiringPage(rows, { productoId: 5, numeroLote: 'L2' }, 0, 20);

    expect(page.contenido.map(r => r.contenedorId)).toEqual([2]);
    expect(page.totalElementos).toBe(1);
  });

  it('should page the whole list', () => {
    const page = expiringPage(rows, {}, 1, 2);

    expect(page.contenido.map(r => r.contenedorId)).toEqual([3]);
    expect(page.totalElementos).toBe(3);
  });
});
