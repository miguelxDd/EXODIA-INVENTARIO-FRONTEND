import { browserSummary, dayKey, reasonLabel } from './auditoria-utils';

describe('auditoria utils', () => {
  const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

  it('should summarize the browser and system', () => {
    expect(browserSummary(`${chrome} Edg/131.0`)).toBe('Edge en Windows');
    expect(browserSummary(chrome)).toBe('Chrome en Windows');
    expect(browserSummary('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1'))
      .toBe('Safari en iOS');
    expect(browserSummary('Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0')).toBe('Firefox en Linux');
    expect(browserSummary('curl/8.5.0')).toBe('curl');
    expect(browserSummary(null)).toBe('Desconocido');
  });

  it('should make reason codes readable and keep written reasons', () => {
    expect(reasonLabel('CLAVE_INCORRECTA')).toBe('Clave incorrecta');
    expect(reasonLabel('Cuenta suspendida')).toBe('Cuenta suspendida');
    expect(reasonLabel(null)).toBe('Sin dato');
  });

  it('should format a local day', () => {
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
