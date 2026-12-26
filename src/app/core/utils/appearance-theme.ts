import { palette } from '@primeuix/themes';
import { APPEARANCE_DENSITY, APPEARANCE_RADIUS } from '@core/constants';
import type { AparienciaResponse, ModoColor } from '@core/models';
import { EXODIA_PRIMARY_PALETTE } from '../../theme/exodia-preset';

const LIGHT_TEXT = '#ffffff';
const DARK_TEXT = '#0f172a';
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const DARK_BACKGROUND = '#0f172a';

// Same rule as the server: 3:1 for interface components in each mode the company allows.
export const MIN_COMPONENT_CONTRAST = 3;

export interface ContrastCheck {
  readonly mode: 'CLARO' | 'OSCURO';
  readonly ratio: number;
  readonly ok: boolean;
}

export type PrimaryPalette = Readonly<Record<string, string>>;

export function normalizeHex(value: string | null | undefined): string | null {
  const color = value?.trim() ?? '';
  return HEX_COLOR.test(color) ? color.toLowerCase() : null;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(i => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(foreground: string, background: string): number {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

export function readableTextOn(background: string): string {
  return contrastRatio(LIGHT_TEXT, background) >= contrastRatio(DARK_TEXT, background) ? LIGHT_TEXT : DARK_TEXT;
}

export function primaryPalette(settings: AparienciaResponse): PrimaryPalette {
  const color = normalizeHex(settings.colorPrimarioEfectivo);
  return color ? palette(color) as PrimaryPalette : EXODIA_PRIMARY_PALETTE;
}

export function buildPresetPatch(settings: AparienciaResponse): Record<string, unknown> {
  const primary = primaryPalette(settings);
  const density = APPEARANCE_DENSITY[settings.densidad];
  return {
    semantic: {
      primary,
      borderRadius: APPEARANCE_RADIUS[settings.redondeo],
      formField: { paddingX: density.field.x, paddingY: density.field.y },
      colorScheme: {
        light: { primary: { contrastColor: readableTextOn(primary['500']) } },
        dark: { primary: { contrastColor: readableTextOn(primary['400']) } },
      },
    },
    components: {
      datatable: {
        headerCell: { padding: density.cell },
        bodyCell: { padding: density.cell },
        footerCell: { padding: density.cell },
      },
    },
  };
}

export function contrastChecks(color: string, mode: ModoColor): ContrastCheck[] {
  const base = normalizeHex(color);
  if (!base) return [];
  const check = (checked: ContrastCheck['mode'], ratio: number): ContrastCheck => ({
    mode: checked,
    ratio,
    ok: ratio >= MIN_COMPONENT_CONTRAST,
  });
  const checks: ContrastCheck[] = [];
  if (mode !== 'OSCURO') checks.push(check('CLARO', contrastRatio(base, '#ffffff')));
  if (mode !== 'CLARO') checks.push(check('OSCURO', contrastRatio((palette(base) as PrimaryPalette)['400'], DARK_BACKGROUND)));
  return checks;
}

// Mirrors the server: the brand color wins when requested and present, otherwise the configured one.
export function effectiveColor(useBrand: boolean, brand: string | null | undefined, configured: string | null | undefined): string | null {
  return (useBrand ? normalizeHex(brand) : null) ?? normalizeHex(configured);
}
