import type { RolDetalle, ServicioAcciones } from '@core/models';
import { accessGroups, isAdministrator } from './access-summary';

describe('access summary', () => {
  it('should tell an administrator by the role code', () => {
    const holding = (codigo: string) => isAdministrator({ roles: [{ id: 1, codigo, nombre: codigo, tipo: 'PLANTILLA' }] });
    expect(holding('administrador')).toBeTrue();
    expect(holding('heredado_administracion')).toBeTrue();
    expect(holding('vendedor')).toBeFalse();
    expect(isAdministrator({})).toBeFalse();
  });

  it('should group the actions of the roles by service with the risky ones first', () => {
    const action = (codigo: string, nombre: string, riesgo: 'BAJO' | 'ALTO') =>
      ({ codigo, nombre, tipo: 'LECTURA', riesgo, alcance: 'SUCURSAL', dependeDe: [] });
    const catalog: ServicioAcciones[] = [
      { servicio: 'ventas', nombre: 'Ventas', porAccion: true, recursos: [{ codigo: 'venta', nombre: 'Ventas', acciones: [
        action('a', 'Consultar ventas', 'BAJO'), action('b', 'Anular ventas', 'ALTO'), action('c', 'Otra', 'BAJO'),
      ] }] },
      { servicio: 'compras', porAccion: true, recursos: [] },
    ];
    const details = [{ permisos: ['a', 'b'] }, { permisos: ['a'] }] as RolDetalle[];
    const groups = accessGroups(details, catalog);
    expect(groups.map(g => [g.service, g.high])).toEqual([['Ventas', 1]]);
    expect(groups[0].actions.map(a => a.name)).toEqual(['Anular ventas', 'Consultar ventas']);
  });
});
