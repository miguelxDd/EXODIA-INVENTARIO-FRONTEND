import { FormControl, Validators } from '@angular/forms';
import { errorMessage } from '@shared/forms/form-errors';
import { PRICE_MESSAGES } from './venta-utils';

describe('PRICE_MESSAGES', () => {
  const message = (value: number | null) =>
    errorMessage(new FormControl(value, [Validators.required, Validators.min(0)]).errors, PRICE_MESSAGES);

  it('says an empty price is mandatory', () => {
    expect(message(null)).toBe('El precio es obligatorio.');
  });

  it('keeps the negative message for negative prices', () => {
    expect(message(-1)).toBe('El precio no puede ser negativo.');
  });
});
