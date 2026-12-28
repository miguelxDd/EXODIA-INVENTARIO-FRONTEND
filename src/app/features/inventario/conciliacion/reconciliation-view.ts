import { RECONCILIATION_UI } from '@core/constants';
import { ConciliacionDiferencia, ConciliacionRegla } from '@core/models';

// The server texts name some records only by their internal number; those are never shown.
const INTERNAL_NUMBER = /(ubicaci[oó]n|bodega|operaci[oó]n|venta)\s+\d+/i;

export interface DifferenceRow {
  readonly rule: string;
  readonly record: string;
  readonly expected: string;
  readonly found: string;
}

const readable = (value: string | null | undefined): string | null =>
  value && !INTERNAL_NUMBER.test(value) ? value : null;

export function differenceRows(
  differences: readonly ConciliacionDiferencia[], rules: readonly ConciliacionRegla[],
): DifferenceRow[] {
  const descriptions = new Map(rules.map(rule => [rule.regla, rule.descripcion]));
  return differences.map(difference => {
    const kind = RECONCILIATION_UI.ENTITY_LABELS[difference.entidad] ?? RECONCILIATION_UI.UNKNOWN_RECORD;
    const detail = readable(difference.detalle);
    return {
      rule: descriptions.get(difference.regla) ?? difference.regla,
      record: detail ? `${kind} · ${detail}` : kind,
      expected: readable(difference.esperado) ?? RECONCILIATION_UI.NOT_SHOWN,
      found: readable(difference.encontrado) ?? RECONCILIATION_UI.NOT_SHOWN,
    };
  });
}
