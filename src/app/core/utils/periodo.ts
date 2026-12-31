const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

export function toPeriodo(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/** `2026-03` reads as `Mar 2026`. */
export function periodoLabel(periodo: string): string {
  const [year, month] = periodo.split('-');
  const name = MESES[Number(month) - 1];
  return name ? `${name} ${year}` : periodo;
}

export function mesesDe(ejercicio: number): string[] {
  return MESES.map((_, i) => `${ejercicio}-${String(i + 1).padStart(2, '0')}`);
}
