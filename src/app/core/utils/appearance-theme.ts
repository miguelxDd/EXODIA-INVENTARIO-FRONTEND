import { palette } from '@primeuix/themes';
import { APPEARANCE_DENSITY, APPEARANCE_RADIUS } from '@core/constants/appearance.constants';
import type { AparienciaResponse, ModoColor } from '@core/models';
import { EXODIA_PRIMARY_PALETTE } from '../../theme/exodia-preset';

const LIGHT_TEXT = '#ffffff';
const DARK_TEXT = '#0f172a';
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const DARK_BACKGROUND = '#0f172a';
// Lightest surface that carries primary text in the dark theme.
const DARK_RAISED_BACKGROUND = '#1e293b';
const DARK_PRIMARY_STEPS = ['400', '300', '200', '100'] as const;
const MIN_TEXT_CONTRAST = 4.5;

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

function darkPrimary(primary: PrimaryPalette): Record<string, string> {
  const found = DARK_PRIMARY_STEPS.findIndex(step => contrastRatio(primary[step], DARK_RAISED_BACKGROUND) >= MIN_TEXT_CONTRAST);
  const index = found < 0 ? DARK_PRIMARY_STEPS.length - 1 : found;
  const step = (offset: number) => `{primary.${DARK_PRIMARY_STEPS[Math.min(index + offset, DARK_PRIMARY_STEPS.length - 1)]}}`;
  return {
    color: step(0),
    hoverColor: step(1),
    activeColor: step(2),
    contrastColor: readableTextOn(primary[DARK_PRIMARY_STEPS[index]]),
  };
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
        dark: { primary: darkPrimary(primary) },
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
