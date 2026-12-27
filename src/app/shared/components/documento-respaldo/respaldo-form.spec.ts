import { respaldoForm, respaldoRequest } from './respaldo-form';

describe('respaldoForm', () => {
  it('is valid when empty and sends nothing', () => {
    const form = respaldoForm();
    expect(form.valid).toBeTrue();
    expect(respaldoRequest(form)).toEqual({});
  });

  it('asks for the three document fields once one is filled', () => {
    const form = respaldoForm();
    form.controls.numero.setValue('DTE-01-0001');
    expect(form.errors).toEqual({ incompleteDocument: ['tipo', 'fecha'] });
    form.patchValue({ tipo: 'DM', fecha: new Date(2026, 11, 5), terceroId: 4 });
    expect(respaldoRequest(form)).toEqual({ documento: { tipo: 'DM', numero: 'DTE-01-0001', fecha: '2026-12-05' }, terceroId: 4 });
  });

  it('can require the document', () => {
    expect(respaldoForm(true).invalid).toBeTrue();
  });
});
