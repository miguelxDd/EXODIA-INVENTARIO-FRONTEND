import { CATALOGO_UI } from '@core/constants';
import { OpcionUnidad } from '@core/models';
import { formatQuantity } from './format-quantity';

export const optionKey = (option: OpcionUnidad): string | null =>
  option.presentacionId != null ? `p${option.presentacionId}` : option.unidadId != null ? `u${option.unidadId}` : null;

// The API takes a unit or a presentation, never both; neither means the base unit.
export const optionBody = (option: OpcionUnidad): { unidadId?: number; presentacionId?: number } =>
  option.presentacionId != null ? { presentacionId: option.presentacionId }
    : option.unidadId != null ? { unidadId: option.unidadId } : {};

export interface CantidadCapturada {
  readonly cantidad: number;
  readonly unidadNombre?: string | null;
  readonly factor?: number | null;
  readonly cantidadBase?: number | null;
}

// Codes such as «UND» stay as they are; names agree with the quantity.
const pluralWord = (word: string): string => {
  if (word === word.toUpperCase() || /[sx]$/i.test(word)) return word;
  if (/z$/i.test(word)) return `${word.slice(0, -1)}ces`;
  if (/ón$/i.test(word)) return `${word.slice(0, -2)}ones`;
  return /[aeiouáéó]$/i.test(word) ? `${word}s` : `${word}es`;
};

export const unitName = (quantity: number, unit: string): string => quantity === 1 ? unit : unit
  .split(' ')
  .map((word, i) => i === 0 || /^(cuadrad[oa]|cúbic[oa]|lineal|corta|larga)$/i.test(word) ? pluralWord(word) : word)
  .join(' ');

export const quantityText = (quantity: number, unit: string | null | undefined): string =>
  [formatQuantity(quantity), unit && unitName(quantity, unit)].filter(Boolean).join(' ');

// Null when the captured unit is already the base one: there is nothing to translate.
export const baseEquivalence = (line: CantidadCapturada, baseName: string | null): string | null =>
  line.factor != null && line.factor !== 1 && line.cantidadBase != null
    ? `= ${quantityText(line.cantidadBase, baseName ?? CATALOGO_UI.UNIT_PICKER.BASE_FALLBACK)}`
    : null;

// Quantities keep the six decimals the API stores, so float sums do not drift.
export const roundQuantity = (value: number): number => Math.round(value * 1e6) / 1e6;
