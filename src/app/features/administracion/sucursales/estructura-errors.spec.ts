import { ADMINISTRACION_UI } from '@core/constants';
import { structureFailure } from './estructura-errors';
import { suggestEstablishmentCode, suggestPointCode } from './estructura-utils';
import { branch, problem, register, second } from './testing-data.spec';

const UI = ADMINISTRACION_UI.BRANCHES.ERRORS;

describe('structureFailure', () => {
  const of = (status: number, code: string, extra?: Record<string, unknown>) =>
    structureFailure(problem(status, code, extra), 'fallback');

  it('should place the validation errors on their fields', () => {
    const failure = of(400, 'CFG-009', { errores: [{ campo: 'codEstable', mensaje: 'debe ser como S002' }] });

    expect(failure.fields).toEqual({ codEstable: 'debe ser como S002' });
    expect(failure.message).toBe('detalle CFG-009');
  });

  it('should show the server text of an unreadable request', () => {
    expect(of(400, 'CFG-400').message).toBe('detalle CFG-400');
  });

  it('should name the missing permission or explain the refusal', () => {
    expect(of(403, 'CFG-403').message).toBe(ADMINISTRACION_UI.COMMON.FORBIDDEN);
  });

  it('should use a text of its own for the structure rules', () => {
    const cases: [number, string, string][] = [
      [404, 'CFG-010', UI.NOT_FOUND], [409, 'CFG-008', UI.STALE], [409, 'CFG-040', UI.MAIN_BRANCH],
      [409, 'CFG-044', UI.LAST_REGISTER], [409, 'CFG-045', UI.INACTIVE_BRANCH], [409, 'CFG-049', UI.KEY_REUSED],
    ];
    for (const [status, code, text] of cases) expect(of(status, code).message).withContext(code).toBe(text);
  });

  it('should mark the repeated code or name', () => {
    expect(of(409, 'CFG-041').fields['codEstable']).toBe('detalle CFG-041');
    expect(of(409, 'CFG-041', { detail: 'El código MH X1 ya lo usa Centro' }).fields['codEstableMH']).toContain('MH');
    expect(of(409, 'CFG-048').fields['nombre']).toBe('detalle CFG-048');
  });

  it('should list the registers that block a deactivation', () => {
    const failure = of(409, 'CFG-042', { datos: { puntosVenta: ['Caja 03', 'Caja 04'] } });

    expect(failure.blocking).toEqual({ registers: ['Caja 03', 'Caja 04'], warehouses: [] });
    expect(failure.message).toBe(UI.BRANCH_IN_USE);
  });

  it('should keep the fallback for anything else', () => {
    expect(of(500, 'CFG-500').message).toBe('fallback');
  });
});

describe('code suggestions', () => {
  it('should continue after the highest establishment code, starting at S002', () => {
    expect(suggestEstablishmentCode([branch()])).toBe('S002');
    expect(suggestEstablishmentCode([branch(), second({ codEstable: 'S007' })])).toBe('S008');
  });

  it('should continue after the highest point of sale of the branch', () => {
    expect(suggestPointCode(branch({ puntosVenta: [] }))).toBe('P001');
    expect(suggestPointCode(branch({ puntosVenta: [register({ codPuntoVenta: 'P004' })] }))).toBe('P005');
  });
});
