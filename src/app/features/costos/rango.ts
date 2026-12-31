import { COSTOS_UI } from '@core/constants/costos.constants';

export function rangeError(from: Date | null, to: Date | null): string | null {
  if (!from || !to) return COSTOS_UI.MARGINS.REQUIRED_DATES;
  const days = Math.round((Date.UTC(to.getFullYear(), to.getMonth(), to.getDate())
    - Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())) / 86_400_000);
  if (days < 0) return COSTOS_UI.MARGINS.RANGE_ORDER;
  return days > 92 ? COSTOS_UI.MARGINS.RANGE_LENGTH : null;
}
