import { FormControl } from '@angular/forms';
import { barcodeValidator, normalizeBarcode } from './barcode-format';

const check = (v: string | null) => barcodeValidator(new FormControl(v));

describe('barcode format', () => {
  it('accepts empty values and trims', () => {
    expect(check('  ')).toBeNull();
    expect(normalizeBarcode('  x ')).toBe('x');
    expect(normalizeBarcode('')).toBeNull();
  });
  it('validates GTIN check digits', () => {
    expect(check('4006381333931')).toBeNull();
    expect(check('4006381333932')).toEqual({ barcodeCheckDigit: true });
    expect(check('96385074')).toBeNull();
    expect(check('036000291452')).toBeNull();
    expect(check('036000291453')).toEqual({ barcodeCheckDigit: true });
  });
  it('accepts internal Code 128 and rejects non ASCII or long values', () => {
    expect(check('INT-0001')).toBeNull();
    expect(check('12345')).toBeNull();
    expect(check('café')).toEqual({ barcodeChars: true });
    expect(check('A'.repeat(49))).toEqual({ barcodeMaxLength: true });
  });
});
