import { LineaEliminacion } from '@core/models/consolidacion.model';

export function cuadra(lines: readonly Pick<LineaEliminacion, 'debe' | 'haber'>[]): boolean {
  const cents = (side: 'debe' | 'haber') => lines.reduce((sum, l) => sum + Math.round((l[side] ?? 0) * 100), 0);
  return cents('debe') > 0 && cents('debe') === cents('haber');
}
