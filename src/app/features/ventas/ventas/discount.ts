import type { TipoDescuento } from '@core/models';

export interface DiscountRule {
  /** Amount in dollars that the typed value means for a line. */
  amount(value: number, gross: number): number;
  fromAmount(amount: number, gross: number): number;
  isValid(value: number, gross: number): boolean;
  body(value: number): { descuento: number } | { tipoDescuento: 'PORCENTAJE'; descuentoPorcentaje: number };
}

// toFixed first: binary floats would round 0.125 down, unlike the server's HALF_UP.
const round = (value: number, decimals: number): number => {
  const scale = 10 ** decimals;
  return Math.round(Number((value * scale).toFixed(6))) / scale;
};

export const lineGross = (quantity: number | null, price: number | null): number => (quantity ?? 0) * (price ?? 0);

export const DISCOUNT_RULES: Record<TipoDescuento, DiscountRule> = {
  MONTO: {
    amount: value => value,
    fromAmount: amount => amount,
    isValid: (value, gross) => value <= round(gross, 2),
    body: value => ({ descuento: value }),
  },
  PORCENTAJE: {
    amount: (value, gross) => Math.min(round(gross * value / 100, 2), Math.floor(Number((gross * 100).toFixed(6))) / 100),
    fromAmount: (amount, gross) => Math.min(100, round(amount * 100 / gross, 4)),
    isValid: value => value <= 100,
    body: value => ({ tipoDescuento: 'PORCENTAJE', descuentoPorcentaje: value }),
  },
};
