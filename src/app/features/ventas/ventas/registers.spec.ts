import { Sucursal } from '@core/models';
import { defaultRegister, establishmentName, registerOptions, ruleField } from './registers';

export const branch = (id: number, headOffice: boolean, registers: [number, boolean][], active = true): Sucursal => ({
  id, codigo: `00${id}`, nombre: headOffice ? 'Casa matriz' : `Sucursal 0${id}`, esCasaMatriz: headOffice, activa: active,
  estado: active ? 'ACTIVA' : 'INACTIVA', tipoEstablecimiento: '02', codEstable: 'S001', codigosVerificados: true, version: 0,
  puntosVenta: registers.map(([registerId, on]) => ({
    id: registerId, sucursalId: id, codigo: `00${registerId}`, numero: registerId, nombre: `Caja 0${registerId}`,
    codPuntoVenta: 'P001', activo: on, version: 0,
  })),
} as Sucursal);

describe('registers', () => {
  it('names each active register with its branch', () => {
    const options = registerOptions([branch(1, true, [[1, true]]), branch(2, false, [[3, true], [4, false]])]);
    expect(options.map(o => o.label)).toEqual(['Caja 01 · Casa matriz', 'Caja 03 · Sucursal 02']);
  });

  it('keeps the inactive register of the sale, disabled', () => {
    const options = registerOptions([branch(2, false, [[4, false]])], 4);
    expect(options).toEqual([jasmine.objectContaining({ id: 4, disabled: true })]);
  });

  it('takes the only register of the head office', () => {
    expect(defaultRegister([branch(1, true, [[1, true]]), branch(2, false, [[3, true], [4, true]])])).toBe(1);
  });

  it('takes the only register of the company when the head office has none', () => {
    expect(defaultRegister([branch(1, true, []), branch(2, false, [[3, true]])])).toBe(3);
  });

  it('leaves the choice to the user with several registers', () => {
    expect(defaultRegister([branch(1, true, [[1, true], [2, true]])])).toBeNull();
  });

  it('says a sale without register is unassigned', () => {
    expect(establishmentName(null)).toBe('Sin asignar');
  });

  it('puts the warehouse rule under the warehouse', () => {
    expect(ruleField('VEN-SUC-002')).toBe('bodegaId');
    expect(ruleField('VEN-SUC-001')).toBe('puntoVentaId');
    expect(ruleField('VEN-503')).toBeNull();
  });
});
