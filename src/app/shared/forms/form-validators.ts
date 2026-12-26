import { ValidatorFn } from '@angular/forms';

/** Rejects text made only of spaces; reported as a missing value. */
export const notBlank: ValidatorFn = control =>
  typeof control.value === 'string' && control.value.length > 0 && !control.value.trim() ? { required: true } : null;
