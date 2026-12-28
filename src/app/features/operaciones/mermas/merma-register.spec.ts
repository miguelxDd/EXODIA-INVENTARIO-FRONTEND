import { EvaluacionMerma } from '@core/models';
import { allowedModes, maxQuantity } from './merma-register';

const EVALUATION: EvaluacionMerma = {
  contenedorId: 1, contenedorCodigo: 'C-1', productoId: 2, unidadId: 3, bodegaId: 4, disponible: 10, exigeApartar: false, pendienteApartado: 0,
};

describe('merma register rules', () => {
  it('should only set apart when the company requires it and nothing is set apart', () => {
    expect(allowedModes({ ...EVALUATION, exigeApartar: true })).toEqual(['apartar']);
  });

  it('should limit the write off to what is set apart when the company requires it', () => {
    expect(maxQuantity({ ...EVALUATION, exigeApartar: true, pendienteApartado: 4 }, 'baja')).toBe(4);
  });

  it('should not set apart twice the same quantity', () => {
    expect(maxQuantity({ ...EVALUATION, pendienteApartado: 4 }, 'apartar')).toBe(6);
  });
});
