import type { ServicioAcciones } from '@core/models';
import { closure, indexActions, missingDependency, plain, toggle } from './matrix-utils';

const action = (codigo: string, dependeDe: string[] = []) =>
  ({ codigo, nombre: codigo, tipo: 'LECTURA', riesgo: 'BAJO' as const, alcance: 'NINGUNO', dependeDe });

export const CATALOG: ServicioAcciones[] = [{
  servicio: 'ventas', nombre: 'Ventas', porAccion: true,
  recursos: [{ codigo: 'venta', nombre: 'Ventas', acciones: [
    action('ventas.venta.consultar'),
    action('ventas.venta.crear', ['ventas.venta.consultar']),
    action('ventas.venta.anular', ['ventas.venta.crear']),
  ] }],
}];

describe('matrix utils', () => {
  const index = indexActions(CATALOG);

  it('should check what an action needs, however deep', () => {
    expect([...toggle(new Set(), ['ventas.venta.anular'], true, index)].sort())
      .toEqual(['ventas.venta.anular', 'ventas.venta.consultar', 'ventas.venta.crear']);
  });

  it('should uncheck whatever needs the unchecked action', () => {
    const all = new Set(closure('ventas.venta.anular', index));
    expect([...toggle(all, ['ventas.venta.crear'], false, index)]).toEqual(['ventas.venta.consultar']);
  });

  it('should block an action whose dependency the actor lacks', () => {
    const held = new Set(['ventas.venta.crear']);
    expect(missingDependency('ventas.venta.crear', held, index)).toBe('ventas.venta.consultar');
    held.add('ventas.venta.consultar');
    expect(missingDependency('ventas.venta.crear', held, index)).toBeNull();
  });

  it('should search without accents or case', () => {
    expect(plain('Órdenes')).toBe('ordenes');
  });
});
