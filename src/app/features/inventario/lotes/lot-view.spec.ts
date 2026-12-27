import { LotStockRow } from '@core/models';
import { availableByLot, daysText, lotStateTag } from './lot-view';

const row = (loteId: number, unidadId: number, unidadNombre: string, disponible: number) =>
  ({ loteId, unidadId, unidadNombre, disponible }) as LotStockRow;

describe('lot view', () => {
  it('adds the warehouses of a lot in the same unit and never mixes units', () => {
    const result = availableByLot([row(1, 1, 'Unidad', 4), row(1, 1, 'Unidad', 6), row(1, 2, 'Caja', 1), row(2, 1, 'Unidad', 0)]);

    expect(result.get(1)).toBe('10 Unidad · 1 Caja');
    expect(result.get(2)).toBe('0 Unidad');
  });

  it('describes past and missing expiry dates', () => {
    expect(daysText(-3)).toBe('Hace 3');
    expect(daysText(0)).toBe('0');
    expect(daysText(undefined)).toBe('-');
  });

  it('colors the expiry state', () => {
    expect(lotStateTag('VENCIDO')).toEqual({ stateLabel: 'Vencido', stateSeverity: 'danger' });
  });
});
