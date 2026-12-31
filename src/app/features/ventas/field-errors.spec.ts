import { FORM_UI } from '@core/constants/form.constants';
import { ServerFieldErrors } from '@core/utils/server-field-errors';
import { showFieldErrors } from './field-errors';

const rejected = (campo: string) => ({ status: 422, error: { mensaje: 'No se pudo', errores: [{ campo, mensaje: 'Revisa esto' }] } });

describe('showFieldErrors', () => {
  it('puts a nested request path under the field of the form', () => {
    const fields = new ServerFieldErrors();
    const banner = showFieldErrors(fields, rejected('parametros.escalones[1].desde'), ['escalones.*.desde'], /^parametros\./);
    expect(fields.of('escalones.1.desde')).toBe('Revisa esto');
    expect(banner).toBe(FORM_UI.ERRORS.CHECK_FIELDS);
  });

  it('leaves the banner to the caller when no shown field is named', () => {
    const fields = new ServerFieldErrors();
    expect(showFieldErrors(fields, rejected('otro'), ['nombre'])).toBeNull();
    expect(fields.of('otro')).toBeNull();
  });
});
