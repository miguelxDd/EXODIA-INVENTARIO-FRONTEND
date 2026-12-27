import { COMPRAS_UI } from '@core/constants';
import { LineaOrdenCompra } from '@core/models';
import { quantityText, roundQuantity } from '@core/utils/unidad-opcion';
import { HttpErrorResponse } from '@angular/common/http';

export type UiError = HttpErrorResponse & { userMessage?: string };

export const toIsoDate = (date: Date): string => {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

// Parse as local date: new Date('2026-12-01') is UTC and shows the previous day west of Greenwich.
export const fromIsoDate = (iso: string): Date => {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
};

export { roundQuantity };

export const serverDetail = (err: UiError): string => {
  const message = err.error?.mensaje;
  return typeof message === 'string' ? message : '';
};

export interface PendingSummary {
  readonly lines: number;
  // Total in the base unit; null when the pending lines do not share one.
  readonly quantity: number | null;
  readonly unitName: string | null;
  // Product whose base unit names the total, when no pending line was captured in it.
  readonly productoId: number | null;
}

export function summarizePending(lines: readonly LineaOrdenCompra[]): PendingSummary {
  const pending = lines.filter(line => line.saldo > 0);
  const bases = new Set(pending.map(line => line.unidadBaseId ?? `line-${line.id}`));
  if (bases.size !== 1) return { lines: pending.length, quantity: null, unitName: null, productoId: null };
  const known = pending[0].unidadBaseId != null;
  const unitName = pending.find(line => !known || line.factor === 1)?.unidadNombre ?? null;
  return {
    lines: pending.length,
    quantity: pending.reduce((sum, line) => roundQuantity(sum + (known ? line.saldoBase ?? line.saldo : line.saldo)), 0),
    unitName,
    productoId: unitName === null && known ? pending[0].productoId : null,
  };
}

export function pendingText(summary: PendingSummary, baseName: string | null): string {
  if (summary.lines === 0) return COMPRAS_UI.PENDING.NONE;
  return summary.quantity === null
    ? COMPRAS_UI.PENDING.LINES(summary.lines)
    : quantityText(summary.quantity, summary.unitName ?? baseName ?? COMPRAS_UI.PENDING.BASE_UNIT);
}
