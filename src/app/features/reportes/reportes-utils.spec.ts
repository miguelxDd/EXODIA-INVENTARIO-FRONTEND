import { REPORTES_UI } from '@core/constants/reportes.constants';
import { buildParameterForm, loadErrorMessage, periodError, toParameters } from './reportes-utils';

describe('reportes utils', () => {
  it('should require only the mandatory parameters', () => {
    const form = buildParameterForm([
      { nombre: 'desde', tipo: 'FECHA', obligatorio: true, descripcion: '' },
      { nombre: 'bodegaId', tipo: 'ENTERO', obligatorio: false, descripcion: '' },
    ]);

    expect(form.controls['desde'].valid).toBeFalse();
    expect(form.controls['bodegaId'].valid).toBeTrue();
  });

  it('should send local dates and skip empty values', () => {
    const parameters = toParameters({ desde: new Date(2026, 0, 5), productoId: 3, bodegaId: null });

    expect(parameters).toEqual({ desde: '2026-01-05', productoId: '3' });
  });

  it('should reject inverted periods and periods of a year or more', () => {
    const start = new Date(2026, 0, 1);

    expect(periodError(start, new Date(2025, 11, 31))).toBe(REPORTES_UI.FORM.PERIOD_ORDER);
    expect(periodError(start, new Date(2027, 0, 1))).toBe(REPORTES_UI.FORM.PERIOD_LENGTH);
    expect(periodError(start, new Date(2026, 11, 31))).toBeNull();
  });

  it('should explain a missing permission', () => {
    expect(loadErrorMessage({ status: 403 }, 'x')).toBe(REPORTES_UI.COMMON.FORBIDDEN);
  });
});
