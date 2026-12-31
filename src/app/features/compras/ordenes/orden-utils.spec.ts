import { COMPRAS_UI } from '@core/constants';
import { LineaOrdenCompra } from '@core/models';
import { pendingText, summarizePending, UiError, actionFailure } from './orden-utils';

const line = (values: Partial<LineaOrdenCompra>): LineaOrdenCompra =>
  ({ id: 1, productoId: 9, unidadBaseId: 2, factor: 1, unidadNombre: 'Unidad', ...values }) as LineaOrdenCompra;
const boxes = line({ id: 2, factor: 24, unidadNombre: 'Caja ×24', saldo: 2, saldoBase: 48 });

describe('summarizePending', () => {
  it('adds the base balances of lines captured in different units', () => {
    const summary = summarizePending([line({ saldo: 5, saldoBase: 5 }), boxes]);
    expect(pendingText(summary, null)).toBe('53 Unidades');
  });

  it('asks for the base unit name when no pending line was captured in it', () => {
    const summary = summarizePending([boxes]);
    expect(summary.productoId).toBe(9);
    expect(pendingText(summary, 'Unidad')).toBe('48 Unidades');
  });

  it('counts the pending lines when their base units differ', () => {
    const summary = summarizePending([boxes, line({ unidadBaseId: 3, saldo: 1.5, saldoBase: 1.5 })]);
    expect(pendingText(summary, null)).toBe('2 líneas con saldo');
  });

  it('ignores received lines', () => {
    expect(pendingText(summarizePending([line({ saldo: 0, saldoBase: 0 })]), null)).toBe('Sin saldo');
  });

  it('takes the unit of a line older than the units from its product', () => {
    const old = line({ unidadBaseId: undefined, unidadNombre: null, factor: undefined, saldo: 15, saldoBase: undefined });
    const summary = summarizePending([old]);
    expect(summary.productoId).toBe(9);
    expect(pendingText(summary, 'Unidad')).toBe('15 Unidades');
  });
});

describe('actionFailure', () => {
  const failure = (status: number, codigo: string, detail: string) =>
    actionFailure({ status, error: { codigo, detail } } as UiError);

  it('tells a stale order apart from a named rule, and reads the order again in both', () => {
    expect(failure(409, 'COM-409', 'Versión desactualizada'))
      .toEqual({ message: COMPRAS_UI.DETAIL.ACTION_CONFLICT, reload: true });
    expect(failure(409, 'COM-APR-006', 'No puedes aprobar lo que pediste'))
      .toEqual({ message: 'No puedes aprobar lo que pediste', reload: true });
  });

  it('asks to try later when a service is down', () => {
    const { message, reload } = failure(503, 'COM-503', 'Catálogo no responde');
    expect(message).toBe(`Catálogo no responde. ${COMPRAS_UI.DETAIL.UNAVAILABLE_HINT}`);
    expect(reload).toBeFalse();
  });
});
