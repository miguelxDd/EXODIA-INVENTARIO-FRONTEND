import { nextStates } from './expediente-embarques.component';
import { usualClass } from './gasto-dialog.component';

describe('Import files', () => {
  it('moves shipments only forward and cancels only before dispatch', () => {
    expect(nextStates('PROGRAMADO')).toContain('CANCELADO');
    expect(nextStates('EN_ADUANA')).toEqual(['EN_ADUANA', 'LIBERADO', 'ENTREGADO']);
    expect(nextStates('CANCELADO')).toEqual([]);
  });

  it('suggests the tax document the server would assume', () => {
    expect(usualClass('DAI', 0)).toBe('DUCA');
    expect(usualClass('FLETE', 13)).toBe('CCF');
    expect(usualClass('SEGURO', 0)).toBe('OTRO');
  });
});
