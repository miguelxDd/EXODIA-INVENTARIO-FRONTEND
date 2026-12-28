import { WarehouseSetup, WarehouseType } from '@core/models';
import { setupChange, typeRows } from './warehouse-types.form';

const type = (codigo: string, extra: Partial<WarehouseType> = {}): WarehouseType => ({
  codigo, nombre: codigo, nombreSistema: codigo, activo: true, orden: 1, retirado: false, desactivable: true, efecto: '',
  despacha: true, reserva: true, exigeMotivo: false, ...extra,
});

const SAVED: WarehouseSetup = {
  version: 3, mermaExigeApartar: false, prioridadZona: 'DESEMPATE',
  tiposZona: [type('PICKING', { nombre: 'Surtido' }), type('MERMA')], tiposUbicacion: [type('GENERAL', { desactivable: false })],
};

describe('warehouse types form', () => {
  const value = () => ({
    mermaExigeApartar: false, prioridadZona: 'DESEMPATE' as const,
    zones: typeRows(SAVED.tiposZona).map(row => row.getRawValue()),
    locations: typeRows(SAVED.tiposUbicacion).map(row => row.getRawValue()),
  });

  it('should only carry the version when nothing changed', () => {
    expect(setupChange(value(), SAVED)).toEqual({ version: 3 });
  });

  it('should send an empty name to go back to the system one', () => {
    const changed = value();
    changed.zones[0].nombre = '';

    expect(setupChange(changed, SAVED).tipos).toEqual([{ categoria: 'ZONA', codigo: 'PICKING', nombre: '' }]);
  });

  it('should not let a fixed type be switched off', () => {
    expect(typeRows(SAVED.tiposUbicacion)[0].controls.activo.disabled).toBeTrue();
  });
});
