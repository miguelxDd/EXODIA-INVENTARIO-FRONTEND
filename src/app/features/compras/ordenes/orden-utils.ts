import { COMPRAS_UI } from '@core/constants';
import { LineaOrdenCompra } from '@core/models';
import { quantityText, roundQuantity } from '@core/utils/unidad-opcion';
import { HttpErrorResponse } from '@angular/common/http';
import { forbiddenText, readApiError, serverMessage } from '@core/utils/api-error';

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
  return serverMessage(err) ?? '';
};

/** A local failure keeps its own message; an HTTP one never shows Angular's. */
export const failureText = (err: unknown, fallback: string): string => {
  const { status, message } = err as UiError & { message?: string };
  if (status === undefined) return message || fallback;
  return serverMessage(err) || (status === 0 ? readApiError(err).mensaje : fallback);
};

export const isInactiveBranch = (err: UiError): boolean =>
  err.status === 409 && readApiError(err).codigo === 'COM-SUC-002';

export const isInactiveWarehouse = (err: UiError): boolean =>
  err.status === 409 && readApiError(err).codigo === 'COM-BOD-001';

export const withHint = (detail: string, hint: string): string =>
  detail ? `${detail.replace(/\.$/, '')}. ${hint}` : hint;

// «COM-409» is a plain conflict (stale version or state); a named rule reads «COM-APR-006».
const RULE_CODE = /^COM-[A-Z]{3}-\d{3}$/;

export interface ActionFailure {
  readonly message: string;
  /** The order on screen may no longer be the stored one. */
  readonly reload: boolean;
}

export function actionFailure(err: UiError): ActionFailure {
  const ui = COMPRAS_UI.DETAIL;
  const stay = (message: string): ActionFailure => ({ message, reload: false });
  if (isInactiveWarehouse(err)) return stay(withHint(serverDetail(err), ui.INACTIVE_WAREHOUSE_HINT));
  if (isInactiveBranch(err)) return stay(withHint(serverDetail(err), ui.INACTIVE_BRANCH_HINT));
  if (err.status === 503) return stay(withHint(serverDetail(err), ui.UNAVAILABLE_HINT));
  if (err.status === 403) return stay(forbiddenText(err, COMPRAS_UI.COMMON.FORBIDDEN_HINT));
  if (err.status === 422) return stay(serverDetail(err) || ui.BLOCKED);
  if (err.status === 409) {
    const rule = RULE_CODE.test(readApiError(err).codigo ?? '');
    return { message: rule ? serverDetail(err) || ui.BLOCKED : ui.ACTION_CONFLICT, reload: true };
  }
  return stay(err.userMessage ?? ui.ACTION_ERROR);
}

export interface PendingSummary {
  readonly lines: number;
  // Total in the base unit; null when the pending lines do not share one.
  readonly quantity: number | null;
  readonly unitName: string | null;
  // Product whose base unit names the total, when no pending line brings that name.
  readonly productoId: number | null;
}

/** Goods with a product are the only lines a warehouse receives. */
export const isReceivable = (line: LineaOrdenCompra): boolean =>
  (line.tipoLinea ?? 'BIEN') === 'BIEN' && !line.categoriaActivo && line.productoId != null;

export const isService = (line: LineaOrdenCompra): boolean =>
  line.tipoLinea === 'SERVICIO' || line.tipoLinea === 'GASTO';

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
    productoId: unitName === null ? pending[0].productoId : null,
  };
}

export function pendingText(summary: PendingSummary, baseName: string | null): string {
  if (summary.lines === 0) return COMPRAS_UI.PENDING.NONE;
  return summary.quantity === null
    ? COMPRAS_UI.PENDING.LINES(summary.lines)
    : quantityText(summary.quantity, summary.unitName ?? baseName ?? COMPRAS_UI.PENDING.BASE_UNIT);
}
