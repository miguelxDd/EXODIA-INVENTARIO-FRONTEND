import { ValidatorFn } from '@angular/forms';

/** Same as Validators.pattern, ignoring the spaces around a pasted value. */
export function trimmedPattern(pattern: RegExp): ValidatorFn {
  return control => {
    const value = typeof control.value === 'string' ? control.value.trim() : '';
    return !value || pattern.test(value) ? null : { pattern: true };
  };
}

/** Rejects text made only of spaces; reported as a missing value. */
export const notBlank: ValidatorFn = control =>
  typeof control.value === 'string' && control.value.length > 0 && !control.value.trim() ? { required: true } : null;
