import { DISCOUNT_RULES } from './discount';

describe('discount rules', () => {
  const percent = DISCOUNT_RULES.PORCENTAJE;

  it('rounds half a cent up like the server', () => {
    expect(percent.amount(2.5, 5)).toBe(0.13);
    expect(percent.amount(10, 1.25)).toBe(0.13);
  });

  it('never exceeds the amount of the line', () => {
    expect(percent.amount(100, 1.005)).toBe(1);
  });

  it('turns an amount into a percentage that gives the same money', () => {
    const value = percent.fromAmount(1, 3);
    expect(value).toBe(33.3333);
    expect(percent.amount(value, 3)).toBe(1);
  });

  it('sends the percentage without an amount', () => {
    expect(percent.body(15)).toEqual({ tipoDescuento: 'PORCENTAJE', descuentoPorcentaje: 15 });
    expect(DISCOUNT_RULES.MONTO.body(2)).toEqual({ descuento: 2 });
  });
});
