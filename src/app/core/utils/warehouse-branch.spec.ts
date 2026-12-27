import { warehouseBranchName, warehouseOptions } from './warehouse-branch';

describe('warehouse branch', () => {
  const central = { id: 1, codigo: 'BC', nombre: 'Central', sucursal: { id: 10, nombre: 'Casa matriz', asignada: false } };
  const second = { id: 2, codigo: 'BS', nombre: 'Secundaria', sucursal: { id: 11, nombre: 'Sucursal 02', asignada: true } };

  it('should describe an unassigned warehouse as the head office', () => {
    expect(warehouseBranchName(central.sucursal)).toBe('Casa matriz (sin asignar)');
    expect(warehouseBranchName(second.sucursal)).toBe('Sucursal 02');
    expect(warehouseBranchName({ asignada: true })).toBe('Sucursal no disponible');
  });

  it('should add the branch to the options only when there are several', () => {
    expect(warehouseOptions([central]).map(o => o.label)).toEqual(['BC · Central']);
    expect(warehouseOptions([central, second]).map(o => o.label))
      .toEqual(['BC · Central (Casa matriz (sin asignar))', 'BS · Secundaria (Sucursal 02)']);
  });
});
