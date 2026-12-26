import type { TipoDocumentoVenta } from '@core/models';
export { fromIsoDate, roundQuantity, serverDetail, toIsoDate } from '../../compras/ordenes/orden-utils';
export type { UiError } from '../../compras/ordenes/orden-utils';

export const IVA_RATE = 0.13;

const round2 = (value: number): number => Math.round(value * 100) / 100;

export interface VentaTotals { subtotal: number; iva: number; total: number }

// Mirrors the backend strategies: 01 extracts VAT from the price, 03 adds it on top.
export const estimateTotals = (type: TipoDocumentoVenta, amounts: readonly number[]): VentaTotals => {
  const sum = round2(amounts.reduce((acc, amount) => acc + amount, 0));
  if (type === '01') {
    const subtotal = round2(sum / (1 + IVA_RATE));
    return { subtotal, iva: round2(sum - subtotal), total: sum };
  }
  const iva = round2(sum * IVA_RATE);
  return { subtotal: sum, iva, total: round2(sum + iva) };
};
