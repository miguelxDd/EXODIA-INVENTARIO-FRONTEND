import { completeLines, definitionInputs, ruleForm, versionRequest } from './regla-form';

describe('rule form', () => {
  it('sends a fixed account or a mapping, never both', () => {
    const form = ruleForm();
    form.controls.lineas.at(0).patchValue({ cuenta: '1101', importe: 'total' });
    form.controls.lineas.at(1).patchValue({ modo: 'mapa', cuenta: '9999', atributo: 'formaPago', importe: 'neto+iva' });
    expect(completeLines(form)).toBeFalse();
    const { lineas } = versionRequest(form).definicion;
    expect(lineas[0]).toEqual(jasmine.objectContaining({ cuenta: '1101', mapeo: null }));
    expect(lineas[1].cuenta).toBeNull();
    expect(lineas[1].mapeo?.atributo).toBe('formaPago');
  });

  it('asks the simulation for every amount and attribute the rule reads', () => {
    expect(definitionInputs({
      condiciones: { claseCompra: 'GASTO' }, concepto: null,
      lineas: [{ sentido: 'DEBE', cuenta: null, mapeo: { atributo: 'formaPago', cuentas: {} }, importe: 'neto+iva', opcional: false }],
    })).toEqual({ importes: ['neto', 'iva'], atributos: ['claseCompra', 'formaPago'] });
  });
});
