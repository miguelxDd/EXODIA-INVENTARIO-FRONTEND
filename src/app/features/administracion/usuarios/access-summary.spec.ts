import type { Rol, RolDetalle, ServicioAcciones } from '@core/models';
import { accessGroups, effectiveRoleIds, modulesWithoutDetail } from './access-summary';

const role = (id: number, tipo: Rol['tipo'], codigo: string): Rol => ({
  id, codigo, nombre: codigo, descripcion: null, tipo, copiadoDe: null, acciones: 1, usuarios: 0, version: 0,
  activo: true, asignable: true, modificadoEn: null,
});
const roles = [
  role(1, 'PLANTILLA', 'vendedor'), role(2, 'HEREDADO', 'heredado_ventas'), role(3, 'HEREDADO', 'heredado_ventas_admin'),
  role(4, 'HEREDADO', 'heredado_administracion'),
];

describe('access summary', () => {
  it('should add the module roles and, for an administrator, their administration', () => {
    expect(effectiveRoleIds(roles, [1], [], false)).toEqual([1]);
    expect(effectiveRoleIds(roles, [1], ['ventas'], false)).toEqual([1, 2]);
    expect(effectiveRoleIds(roles, [], ['ventas'], true)).toEqual([2, 3, 4]);
    expect(effectiveRoleIds(roles, [2, 4], [], false)).toEqual([2, 3, 4]);
    expect(modulesWithoutDetail(roles, ['ventas', 'alta_empresas'])).toEqual(['alta_empresas']);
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
