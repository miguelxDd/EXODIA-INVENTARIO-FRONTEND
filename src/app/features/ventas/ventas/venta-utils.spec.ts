import { estimateTotals } from './venta-utils';

describe('estimateTotals', () => {
  it('extracts VAT from the total for factura 01', () => {
    expect(estimateTotals('01', [113])).toEqual({ subtotal: 100, iva: 13, total: 113 });
  });

  it('adds VAT on top for credito fiscal 03', () => {
    expect(estimateTotals('03', [60, 40])).toEqual({ subtotal: 100, iva: 13, total: 113 });
  });

  it('returns zeros without lines', () => {
    expect(estimateTotals('01', [])).toEqual({ subtotal: 0, iva: 0, total: 0 });
  });
});
