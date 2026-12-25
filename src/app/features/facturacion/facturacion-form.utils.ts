import { ValidationErrors } from '@angular/forms';

export function trimmed(value: string): string {
  return value.trim();
}

export function nullable(value: string): string | null {
  return value.trim() || null;
}

// NIT (36) has 14 digits and DUI (13) has 9; hyphens are ignored.
export function documentNumberValidator(type: string, number: string): ValidationErrors | null {
  const digits = number.replace(/[-\s]/g, '');
  if (!digits) {
    return null;
  }
  if (type === '36' && !/^\d{14}$/.test(digits)) {
    return { nit: true };
  }
  if (type === '13' && !/^\d{9}$/.test(digits)) {
    return { dui: true };
  }
  return null;
}
