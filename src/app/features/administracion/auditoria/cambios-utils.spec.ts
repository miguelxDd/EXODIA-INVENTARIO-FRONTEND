import type { AccionCambio, CambioPermiso } from '@core/models';
import { type ChangeContext, changeRow } from './cambios-utils';

const context: ChangeContext = {
  actionName: code => (code === 'ventas.venta.consultar' ? 'Consultar ventas' : undefined),
  moduleName: code => (code === 'ventas' ? 'Ventas' : code),
  scopeText: () => 'Sucursal 02: todas sus bodegas y cajas',
};

function change(accion: AccionCambio, detalle: Record<string, unknown>, extra: Partial<CambioPermiso> = {}): CambioPermiso {
  return { id: 1, fecha: '2026-12-29T07:00:00Z', actor: { id: 1, usuario: 'admin' }, usuario: null, rol: null, accion, detalle, ip: null, ...extra };
}

describe('changeRow', () => {
  it('should name actions and never show their codes', () => {
    const row = changeRow(change('ROL_EDITADO', {
      nombre: 'Caja', agregadas: ['ventas.venta.consultar'], quitadas: ['x.y.z'], usuariosAfectados: 2, sesionesCerradas: 1,
    }, { rol: { id: 30, nombre: 'Caja' } }), context);
    expect(row.target).toBe('Caja');
    expect(row.lines).toEqual(['Gana: Consultar ventas', 'Pierde: una acción retirada', 'Usuarios afectados: 2', 'Sesiones cerradas: 1']);
  });

  it('should describe a scope by names', () => {
    const scope = { sucursales: { modo: 'TODAS', ids: [] }, bodegas: { modo: 'SUCURSALES', ids: [] }, puntosVenta: { modo: 'SUCURSALES', ids: [] } };
    const row = changeRow(change('ALCANCE_CAMBIADO', { antes: scope, despues: scope, sesionesCerradas: false },
      { usuario: { id: 5, usuario: 'caja1' } }), context);
    expect(row.target).toBe('caja1');
    expect(row.lines[0]).toBe('Antes: Sucursal 02: todas sus bodegas y cajas');
    expect(row.lines).toContain('Sus sesiones siguieron abiertas');
  });

  it('should list only what changed in the policy', () => {
    const before = { mfa: 'NINGUNO', mfaGraciaDias: 7, duracionSesionMinutos: null, revocacion: 'AL_RESTRINGIR', version: 0 };
    const row = changeRow(change('POLITICA_CAMBIADA', { antes: before, despues: { ...before, revocacion: 'EN_CALIENTE', version: 1 } }), context);
    expect(row.target).toBe('La empresa');
    expect(row.lines).toEqual(['Al quitar permisos: cerrar sesiones → mantener sesiones']);
  });
});
