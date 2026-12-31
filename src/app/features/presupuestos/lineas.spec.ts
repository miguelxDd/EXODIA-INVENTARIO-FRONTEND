import { filasDe, lineasDe, nuevaFila, totalDe } from './lineas';

describe('budget grid', () => {
  const line = (periodo: string, importe: number, centroCostoId: number | null = null) =>
    ({ cuenta: '6101', periodo, centroCostoId, proyectoId: null, sucursalId: null, importe });

  it('should put months of the same account and dimensions in one row', () => {
    const rows = filasDe([line('2027-01', 10), line('2027-03', 30), line('2027-01', 5, 4)], 2027);

    expect(rows.length).toBe(2);
    expect(rows[0].controls.meses.getRawValue().slice(0, 3)).toEqual([10, null, 30]);
  });

  it('should send only the captured months and keep explicit zeros', () => {
    const row = nuevaFila({ cuenta: '6101', centroCostoId: null, proyectoId: null, sucursalId: null }, [0, null, 12.5]);

    expect(lineasDe([row], 2027).map(l => [l.periodo, l.importe])).toEqual([['2027-01', 0], ['2027-03', 12.5]]);
  });

  it('should reject negative amounts and more than two decimals', () => {
    const row = nuevaFila({ cuenta: '6101', centroCostoId: null, proyectoId: null, sucursalId: null }, [-1, 1.234]);

    expect(row.controls.meses.at(0).invalid).toBeTrue();
    expect(row.controls.meses.at(1).invalid).toBeTrue();
  });

  it('should add amounts without floating point noise', () => {
    expect(totalDe([0.1, 0.2, null])).toBe(0.3);
  });
});
