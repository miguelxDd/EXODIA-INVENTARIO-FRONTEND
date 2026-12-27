import { LoteResponse } from '@core/models';
import { lotChange } from './lot-change';

const LOT = { numeroLote: 'L1', fechaVencimiento: '2027-01-31', estado: 'ACTIVO' } as LoteResponse;
const value = { estado: 'ACTIVO', notas: '', numeroLote: 'L1', fechaVencimiento: '2027-01-31', motivo: '' };

describe('lotChange', () => {
  it('should not send number, expiry or reason when they were not corrected', () => {
    const change = lotChange({ ...value, motivo: 'x' }, LOT);

    expect([change.numeroLote, change.fechaVencimiento, change.motivo]).toEqual([undefined, undefined, undefined]);
  });

  it('should send the correction with its reason', () => {
    const change = lotChange({ ...value, numeroLote: ' L2 ', motivo: 'Mal digitado' }, LOT);

    expect(change).toEqual(jasmine.objectContaining({ numeroLote: 'L2', motivo: 'Mal digitado' }));
  });
});
