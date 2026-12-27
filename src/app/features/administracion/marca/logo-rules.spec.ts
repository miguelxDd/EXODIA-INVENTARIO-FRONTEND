import { ADMINISTRACION_UI, LOGO_RULES } from '@core/constants';
import { brandErrorMessage, logoFileProblem, warningSeverity } from './logo-rules';

const UI = ADMINISTRACION_UI.BRAND;
const file = (type: string, size: number) => new File([new Uint8Array(size)], 'logo', { type });
const failure = (status: number, codigo: string, mensaje: string, datos?: object) =>
  ({ status, error: { codigo, mensaje, datos } });

describe('logo rules', () => {
  it('should accept PNG, JPEG and SVG within their limits', () => {
    expect(logoFileProblem(file('image/png', LOGO_RULES.MAX_BYTES))).toBe('');
    expect(logoFileProblem(file('image/jpeg', 10))).toBe('');
    expect(logoFileProblem(file('image/svg+xml', LOGO_RULES.MAX_SVG_BYTES))).toBe('');
  });

  it('should reject WebP and other formats', () => {
    expect(logoFileProblem(file('image/webp', 10))).toBe(UI.LOGO_BAD_TYPE);
    expect(logoFileProblem(file('image/gif', 10))).toBe(UI.LOGO_BAD_TYPE);
    expect(LOGO_RULES.ACCEPT).not.toContain('webp');
  });

  it('should reject an empty file before sending it', () => {
    expect(logoFileProblem(file('image/png', 0))).toBe(UI.LOGO_EMPTY);
  });

  it('should not repeat the server message with a hint', () => {
    for (const motivo of ['TIPO_NO_PERMITIDO', 'DIMENSIONES']) {
      expect(brandErrorMessage(failure(400, 'CFG-020', 'Logo rechazado', { motivo }), 'x')).toBe('Logo rechazado');
    }
  });

  it('should reject files over the size of their format', () => {
    expect(logoFileProblem(file('image/png', LOGO_RULES.MAX_BYTES + 1))).toBe(UI.LOGO_TOO_BIG);
    expect(logoFileProblem(file('image/svg+xml', LOGO_RULES.MAX_SVG_BYTES + 1))).toBe(UI.LOGO_SVG_TOO_BIG);
  });

  it('should treat only the contrast warning as informative', () => {
    expect(warningSeverity('Contraste bajo sobre fondo blanco')).toBe('info');
    expect(warningSeverity('Los documentos PDF no muestran SVG: sube un PNG')).toBe('warn');
  });

  it('should add a hint for each rejection reason', () => {
    for (const [motivo, hint] of Object.entries(UI.LOGO_REASON_HINTS)) {
      expect(brandErrorMessage(failure(400, 'CFG-020', 'Logo rechazado', { motivo }), 'x')).toBe(`Logo rechazado. ${hint}`);
    }
  });

  it('should show the server message of the other logo errors', () => {
    const cases: [number, string][] = [[413, 'CFG-021'], [503, 'CFG-023'], [409, 'CFG-008'], [404, 'CFG-010']];
    for (const [status, codigo] of cases) {
      expect(brandErrorMessage(failure(status, codigo, `Texto ${codigo}`), 'x')).toBe(`Texto ${codigo}`);
    }
  });

  it('should fall back when the API sends no code', () => {
    expect(brandErrorMessage({ status: 500 }, 'Falló')).toBe('Falló');
    expect(brandErrorMessage({ status: 503 }, 'Falló')).toBe(ADMINISTRACION_UI.COMMON.UNAVAILABLE);
  });
});
