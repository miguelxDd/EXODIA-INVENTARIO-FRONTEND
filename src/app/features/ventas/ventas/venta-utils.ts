import { VENTAS_UI } from '@core/constants';
import { forbiddenText } from '@core/utils/api-error';
import { UiError, serverDetail } from '../../compras/ordenes/orden-utils';
import type { TipoDocumentoVenta } from '@core/models';
import type { ErrorMessages } from '@shared/forms/form-errors';
export { fromIsoDate, roundQuantity, serverDetail, toIsoDate } from '../../compras/ordenes/orden-utils';
export type { UiError } from '../../compras/ordenes/orden-utils';

export const IVA_RATE = 0.13;

// Ventas relays Finanzas' credit refusal without its code, only with its name ahead of the reason.
export const isCreditBlock = (status: number, detail: string | null | undefined): boolean =>
  status === 422 && !!detail?.startsWith('Finanzas: ');

export const PRICE_MESSAGES: ErrorMessages = {
  required: VENTAS_UI.FORM.PRICE_REQUIRED,
  min: VENTAS_UI.FORM.PRICE_NON_NEGATIVE,
};

const DATE_TIME = new Intl.DateTimeFormat('es-SV', { dateStyle: 'long', timeStyle: 'short' });

export const longDateTime = (iso: string): string => DATE_TIME.format(new Date(iso));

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

export const MARGIN_CODE = 'VEN-MAR-001';

export const errorText = (err: UiError, fallback: string): string => {
  const detail = serverDetail(err);
  if (err.status === 403) return forbiddenText(err, detail || VENTAS_UI.COMMON.FORBIDDEN_HINT);
  return detail || err.userMessage || fallback;
};
