import { readFactData } from './hecho-datos';

describe('readFactData', () => {
  it('shows amounts, attributes and the third party without ids', () => {
    const data = readFactData(JSON.stringify({
      importes: { total: '113.00' }, atributos: { formaPago: 'CHEQUE', depositoId: '9' },
      tercero: { id: 9, codigo: '0614', nombre: 'Uno' },
    }));
    expect(data.importes).toEqual([{ nombre: 'total', valor: '$113.00' }]);
    expect(data.atributos).toEqual([{ nombre: 'formaPago', valor: 'CHEQUE' }]);
    expect(data.tercero).toBe('0614 · Uno');
  });

  it('copes with data that is not JSON', () => {
    expect(readFactData('nada').importes).toEqual([]);
  });
});
