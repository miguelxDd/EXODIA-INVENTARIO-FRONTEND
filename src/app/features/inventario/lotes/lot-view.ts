import { EXISTENCIAS_LOTE_UI, INVENTARIO_UI } from '@core/constants';
import { LotExpiryState, LotStockRow } from '@core/models';
import { formatQuantity } from '@core/utils/format-quantity';

export const LOT_STATE_SEVERITY: Readonly<Record<LotExpiryState, 'success' | 'warn' | 'danger' | 'secondary'>> = {
  VIGENTE: 'success',
  POR_VENCER: 'warn',
  VENCIDO: 'danger',
  SIN_VENCIMIENTO: 'secondary',
};

export const lotStateTag = (state: LotExpiryState) => ({
  stateLabel: EXISTENCIAS_LOTE_UI.STATES[state],
  stateSeverity: LOT_STATE_SEVERITY[state],
});

export function daysText(days: number | null | undefined): string {
  if (days == null) return INVENTARIO_UI.COMMON.EMPTY_VALUE;
  return days < 0 ? EXISTENCIAS_LOTE_UI.EXPIRED_DAYS(-days) : String(days);
}

/** Available stock of each lot as text; different units are listed, never added. */
export function availableByLot(rows: readonly LotStockRow[]): ReadonlyMap<number, string> {
  const lots = new Map<number, Map<number, { unit: string; quantity: number }>>();
  for (const row of rows) {
    const units = lots.get(row.loteId) ?? new Map<number, { unit: string; quantity: number }>();
    const previous = units.get(row.unidadId)?.quantity ?? 0;
    units.set(row.unidadId, { unit: row.unidadNombre, quantity: previous + row.disponible });
    lots.set(row.loteId, units);
  }
  return new Map([...lots].map(([id, units]) => [
    id, [...units.values()].map(u => `${formatQuantity(u.quantity, 0, 4)} ${u.unit}`).join(' · '),
  ]));
}
