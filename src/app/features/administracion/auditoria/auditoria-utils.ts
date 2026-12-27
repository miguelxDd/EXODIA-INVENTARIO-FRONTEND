import { ADMINISTRACION_UI } from '@core/constants/administracion.constants';

const UI = ADMINISTRACION_UI.AUDIT;

// Order matters: Edge and Opera also announce Chrome, and Chrome announces Safari.
const BROWSERS: readonly (readonly [RegExp, string])[] = [
  [/Edg(e|A|iOS)?\//, 'Edge'], [/OPR\/|Opera/, 'Opera'], [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'], [/Safari\//, 'Safari'],
];
const SYSTEMS: readonly (readonly [RegExp, string])[] = [
  [/Windows/, 'Windows'], [/Android/, 'Android'], [/iPhone|iPad|iPod/, 'iOS'],
  [/Mac OS X|Macintosh/, 'macOS'], [/Linux|X11/, 'Linux'],
];

export function browserSummary(agent: string | null): string {
  if (!agent?.trim()) return UI.UNKNOWN_BROWSER;
  const browser = BROWSERS.find(([pattern]) => pattern.test(agent))?.[1] ?? agent.trim().split(/[/ ]/)[0];
  const system = SYSTEMS.find(([pattern]) => pattern.test(agent))?.[1];
  return system ? UI.BROWSER_ON(browser, system) : browser;
}

export function dayKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
