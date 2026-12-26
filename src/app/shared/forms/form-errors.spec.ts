import { FormControl, Validators } from '@angular/forms';
import { FORM_UI } from '@core/constants/form.constants';
import { errorMessage } from './form-errors';
import { notBlank } from './form-validators';

describe('form errors', () => {
  it('traduce el primer error y respeta los mensajes propios', () => {
    expect(errorMessage({ required: true })).toBe(FORM_UI.ERRORS.REQUIRED);
    expect(errorMessage({ maxlength: { requiredLength: 5 } })).toBe(FORM_UI.ERRORS.MAX_LENGTH(5));
    expect(errorMessage({ pattern: {} }, { pattern: 'Formato de NIT' })).toBe('Formato de NIT');
    expect(errorMessage({ raro: true })).toBe(FORM_UI.ERRORS.INVALID);
    expect(errorMessage(null)).toBeNull();
  });

  it('notBlank trata los espacios como campo vacío', () => {
    expect(notBlank(new FormControl('   '))).toEqual({ required: true });
    expect(notBlank(new FormControl(' a '))).toBeNull();
    expect(new FormControl('', [Validators.required, notBlank]).errors).toEqual({ required: true });
  });
});
