import { totals } from './partida-form-page.component';

describe('partida totals', () => {
  it('balances decimals without a phantom difference', () => {
    const result = totals([
      { sentido: 'DEBE', importe: 0.1 }, { sentido: 'DEBE', importe: 0.2 }, { sentido: 'HABER', importe: 0.3 },
    ]);
    expect(result.cuadra).toBeTrue();
    expect(result.diferencia).toBe(0);
  });

  it('is not balanced while empty', () => {
    expect(totals([{ sentido: 'DEBE', importe: null }]).cuadra).toBeFalse();
  });
});
