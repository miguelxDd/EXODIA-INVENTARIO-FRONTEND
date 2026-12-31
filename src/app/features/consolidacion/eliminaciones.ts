import { CONSOLIDACION_UI } from '@core/constants/consolidacion.constants';
import { LineaEliminacion, MiembroGrupo } from '@core/models/consolidacion.model';

/** The API names the pair of an automatic elimination by company id. */
export function descripcionLegible(description: string, members: readonly MiembroGrupo[]): string {
  const name = (id: string) => members.find(m => m.empresaId === Number(id))?.nombre ?? '—';
  return description.replace(/^Intercompañía (\d+) - (\d+) · (.*)$/,
    (_, a: string, b: string, kind: string) => CONSOLIDACION_UI.ELIMINATIONS.INTERCOMPANY(name(a), name(b), kind));
}

export function cuadra(lines: readonly Pick<LineaEliminacion, 'debe' | 'haber'>[]): boolean {
  const cents = (side: 'debe' | 'haber') => lines.reduce((sum, l) => sum + Math.round((l[side] ?? 0) * 100), 0);
  return cents('debe') > 0 && cents('debe') === cents('haber');
}
