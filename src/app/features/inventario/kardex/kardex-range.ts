// Whole local days: from the first instant of `desde` to the last one of `hasta`.
export function kardexRange(desde: Date | null, hasta: Date | null): { fechaDesde?: string; fechaHasta?: string } {
  const at = (date: Date, hours: number, minutes: number, seconds: number, ms: number) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes, seconds, ms).toISOString();
  return {
    ...(desde ? { fechaDesde: at(desde, 0, 0, 0, 0) } : {}),
    ...(hasta ? { fechaHasta: at(hasta, 23, 59, 59, 999) } : {}),
  };
}
