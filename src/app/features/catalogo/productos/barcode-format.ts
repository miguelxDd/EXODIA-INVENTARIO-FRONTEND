import { AbstractControl, ValidationErrors } from '@angular/forms';

const MAX_LENGTH = 48;
const PRINTABLE_ASCII = /^[\x20-\x7E]+$/;
const GTIN_LENGTHS = new Set([8, 12, 13]);

export function normalizeBarcode(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}

// GS1 modulo 10: weights 3 and 1 alternate from the digit next to the check digit.
function hasValidGtinCheckDigit(code: string): boolean {
  const digits = [...code].map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

export function barcodeValidator(control: AbstractControl<string | null>): ValidationErrors | null {
  const code = normalizeBarcode(control.value);
  if (code === null) return null;
  if (code.length > MAX_LENGTH) return { barcodeMaxLength: true };
  if (/^\d+$/.test(code) && GTIN_LENGTHS.has(code.length)) {
    return hasValidGtinCheckDigit(code) ? null : { barcodeCheckDigit: true };
  }
  return PRINTABLE_ASCII.test(code) ? null : { barcodeChars: true };
}
