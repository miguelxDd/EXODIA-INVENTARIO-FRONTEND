import { differenceRows } from './reconciliation-view';

describe('differenceRows', () => {
  const rules = [{ regla: 'R', invariante: 1, descripcion: 'Saldos', diferencias: 1 }];
  const base = { regla: 'R', invariante: 1, entidadId: 9 };

  it('should name the record by its code', () => {
    const [row] = differenceRows([{ ...base, entidad: 'CONTENEDOR', esperado: '>= 0', encontrado: '-1', detalle: 'INV00000001' }], rules);

    expect(row).toEqual({ rule: 'Saldos', record: 'Contenedor · INV00000001', expected: '>= 0', found: '-1' });
  });

  it('should hide the texts that only carry internal numbers', () => {
    const [row] = differenceRows(
      [{ ...base, entidad: 'CONTENEDOR', esperado: 'bodega 2', encontrado: 'bodega 3', detalle: 'en la ubicacion 14' }], rules);

    expect([row.record, row.expected, row.found]).toEqual(['Contenedor', '—', '—']);
  });
});
