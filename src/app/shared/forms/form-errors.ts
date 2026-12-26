import { ValidationErrors } from '@angular/forms';
import { FORM_UI } from '@core/constants/form.constants';

type Formatter = (detail: any) => string;

const DEFAULTS: Record<string, Formatter> = {
  required: () => FORM_UI.ERRORS.REQUIRED,
  email: () => FORM_UI.ERRORS.EMAIL,
  maxlength: d => FORM_UI.ERRORS.MAX_LENGTH(d.requiredLength),
  minlength: d => FORM_UI.ERRORS.MIN_LENGTH(d.requiredLength),
  min: d => FORM_UI.ERRORS.MIN(d.min),
  max: d => FORM_UI.ERRORS.MAX(d.max),
  pattern: () => FORM_UI.ERRORS.PATTERN,
};

export type ErrorMessages = Readonly<Record<string, string>>;

export function errorMessage(errors: ValidationErrors | null, overrides?: ErrorMessages): string | null {
  const first = errors && Object.entries(errors)[0];
  if (!first) return null;
  const [key, detail] = first;
  return overrides?.[key] ?? DEFAULTS[key]?.(detail) ?? FORM_UI.ERRORS.INVALID;
}
