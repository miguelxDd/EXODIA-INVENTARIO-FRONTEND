import { ContenedorStockResponse, UbicacionResponse } from '@core/models';
import { destinationsFor, isMovable, movementFieldErrors } from './movement-rules';

const row = (change: Partial<ContenedorStockResponse> = {}): ContenedorStockResponse => ({
  contenedorId: 1, codigoBarras: 'INV1', productoId: 2, unidadId: 3, bodegaId: 4, estadoCodigo: 'DISPONIBLE', stockCantidad: 5,
  ...change,
});

describe('movement rules', () => {
  it('should allow a container with free stock', () => {
    expect(isMovable(row())).toBeTrue();
  });

  it('should refuse reserved, travelling and empty containers', () => {
    expect(isMovable(row({ cantidadReservada: 1 }))).toBeFalse();
    expect(isMovable(row({ estadoCodigo: 'EN_TRANSITO' }))).toBeFalse();
    expect(isMovable(row({ stockCantidad: 0 }))).toBeFalse();
  });

  it('should leave out the current location and, when leaving standby, the standby ones', () => {
    const locations = [{ id: 1 }, { id: 2, tipoUbicacion: 'STANDBY' }, { id: 3 }] as UbicacionResponse[];

    expect(destinationsFor(locations, 1, false).map(l => l.id)).toEqual([2, 3]);
    expect(destinationsFor(locations, 1, true).map(l => l.id)).toEqual([3]);
  });
});

describe('movementFieldErrors', () => {
  const rejected = (codigo: string, errores: unknown[] = []) => ({ status: 422, error: { codigo, errores } });

  it('should put the destination rules under the destination', () => {
    expect(movementFieldErrors(rejected('INV-045'), 'Sin espacio')).toEqual({ ubicacionId: 'Sin espacio' });
    expect(movementFieldErrors(rejected('INV-044'), 'Indica el motivo')).toEqual({ comentarios: 'Indica el motivo' });
  });

  it('should use the field the server names and leave the rest to the banner', () => {
    const named = rejected('INV-000', [{ campo: 'ubicacionDestinoId', mensaje: 'no debe ser nulo' }]);
    expect(movementFieldErrors(named, 'x')).toEqual({ ubicacionId: 'no debe ser nulo' });
    expect(movementFieldErrors(rejected('INV-004'), 'Tiene reservas')).toEqual({});
  });
});
