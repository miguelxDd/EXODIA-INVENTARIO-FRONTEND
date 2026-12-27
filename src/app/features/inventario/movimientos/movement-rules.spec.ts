import { ContenedorStockResponse, UbicacionResponse } from '@core/models';
import { destinationsFor, isMovable } from './movement-rules';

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
