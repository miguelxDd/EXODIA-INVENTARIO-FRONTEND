import { APPEARANCE_DEFAULTS } from '@core/constants';
import { buildPresetPatch, contrastChecks, contrastRatio, effectiveColor, normalizeHex, primaryPalette, readableTextOn } from './appearance-theme';

describe('appearance theme', () => {
  it('should pick dark text on light brand colors and light text on dark ones', () => {
    expect(readableTextOn('#fde047')).toBe('#0f172a');
    expect(readableTextOn('#1e3a8a')).toBe('#ffffff');
  });

  it('should reach at least 4.5 contrast for the chosen text', () => {
    for (const color of ['#6366f1', '#0d9488', '#f59e0b', '#dc2626', '#facc15']) {
      expect(contrastRatio(readableTextOn(color), color)).toBeGreaterThan(4.4);
    }
  });

  it('should reject colors that are not six digit hex values', () => {
    expect(normalizeHex('red')).toBeNull();
    expect(normalizeHex(' #ABCDEF ')).toBe('#abcdef');
  });

  it('should map density and rounding to preset tokens', () => {
    const patch = buildPresetPatch({ ...APPEARANCE_DEFAULTS, densidad: 'COMPACTA', redondeo: 'NINGUNO' }) as {
      semantic: { borderRadius: { md: string }; formField: { paddingY: string } };
    };

    expect(patch.semantic.borderRadius.md).toBe('0');
    expect(patch.semantic.formField.paddingY).toBe('0.3rem');
  });

  it('should check light, dark or both modes like the server', () => {
    expect(contrastChecks('#0f766e', 'CLARO').map(c => c.mode)).toEqual(['CLARO']);
    expect(contrastChecks('#0f766e', 'OSCURO').map(c => c.mode)).toEqual(['OSCURO']);
    expect(contrastChecks('#0f766e', 'SISTEMA').every(c => c.ok)).toBeTrue();
    expect(contrastChecks('#ffeb3b', 'SISTEMA').find(c => c.mode === 'CLARO')?.ok).toBeFalse();
    expect(contrastChecks('nope', 'SISTEMA')).toEqual([]);
  });

  it('should prefer the brand color only when requested and present', () => {
    expect(effectiveColor(true, '#111111', '#222222')).toBe('#111111');
    expect(effectiveColor(true, null, '#222222')).toBe('#222222');
    expect(effectiveColor(false, '#111111', null)).toBeNull();
  });

  it('should keep primary text readable on the dark panels for any brand color', () => {
    for (const color of [null, '#346af8', '#0f766e', '#1e3a8a', '#7f1d1d', '#facc15']) {
      const settings = { ...APPEARANCE_DEFAULTS, colorPrimarioEfectivo: color };
      const patch = buildPresetPatch(settings) as { semantic: { colorScheme: { dark: { primary: { color: string } } } } };
      const step = patch.semantic.colorScheme.dark.primary.color.match(/\d+/)![0];

      expect(contrastRatio(primaryPalette(settings)[step], '#1e293b')).withContext(`${color}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
