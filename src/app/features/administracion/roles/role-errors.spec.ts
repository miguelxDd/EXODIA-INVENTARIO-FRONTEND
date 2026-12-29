import { HttpErrorResponse } from '@angular/common/http';
import { ROLES_UI } from '@core/constants/roles.constants';
import { roleErrorMessage } from './role-errors';

const failure = (status: number, codigo: string, extra: Record<string, unknown> = {}) =>
  new HttpErrorResponse({ status, error: { codigo, detail: 'x', ...extra } });

describe('roleErrorMessage', () => {
  it('should give a text of its own to every role error', () => {
    for (let code = 30; code <= 38; code++) {
      expect(ROLES_UI.ERRORS[`ACC-0${code}`]).withContext(`ACC-0${code}`).toBeTruthy();
    }
  });

  it('should name the actions the actor is missing', () => {
    const error = failure(403, 'ACC-035', { errores: [{ campo: 'ventas.venta.anular', mensaje: 'Anular ventas' }] });
    expect(roleErrorMessage(error, 'fallo')).toBe(`${ROLES_UI.ERRORS['ACC-035']} Te faltan: Anular ventas.`);
  });

  it('should tell a wider scope apart', () => {
    const error = failure(403, 'ACC-035', { detail: 'No puedes conceder más alcance que el tuyo' });
    expect(roleErrorMessage(error, 'fallo')).toBe(ROLES_UI.SCOPE_TOO_WIDE);
  });

  it('should keep the fallback for other errors', () => {
    expect(roleErrorMessage(failure(500, 'ACC-999'), 'fallo')).toBe('fallo');
  });
});
