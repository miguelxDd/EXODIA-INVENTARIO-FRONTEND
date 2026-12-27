// Mirror of com.exodia.codigos.gs1.LectorGs1: any rule change starts in src/testing/gs1-casos.json.

export interface ElementoGs1 {
  readonly ia: string;
  readonly valor: string;
}

export interface LecturaGs1 {
  readonly prefix: string | null;
  readonly elements: readonly ElementoGs1[];
  readonly readable: string;
  readonly data: string;
  readonly sscc?: string;
  readonly gtin?: string;
  readonly contentGtin?: string;
  readonly batch?: string;
  readonly serial?: string;
  // ISO yyyy-mm-dd.
  readonly expiry?: string;
  readonly production?: string;
  readonly bestBefore?: string;
  readonly quantity?: number;
  readonly containedUnits?: number;
  readonly netWeightKg?: string;
}

// What a reading carries besides the article or container it names.
export interface Gs1Data {
  readonly batch?: string;
  readonly expiry?: string;
  readonly quantity?: number;
  readonly serial?: string;
}

export type Gs1Result =
  | { readonly status: 'ok'; readonly reading: LecturaGs1 }
  | { readonly status: 'not-gs1' | 'invalid'; readonly error: string };

type Rule = 'none' | 'check-digit' | 'date' | 'decimals';

interface Definition {
  readonly prefix: string;
  // Last-digit variants of a family such as 310n.
  readonly family?: string;
  readonly numeric: boolean;
  readonly length: number;
  readonly fixed: boolean;
  readonly rule: Rule;
}

const define = (prefix: string, numeric: boolean, length: number, fixed: boolean, rule: Rule = 'none', family?: string): Definition =>
  ({ prefix, numeric, length, fixed, rule, family });

const DEFINITIONS: readonly Definition[] = [
  define('00', true, 18, true, 'check-digit'),
  define('01', true, 14, true, 'check-digit'),
  define('02', true, 14, true, 'check-digit'),
  define('10', false, 20, false),
  ...['11', '12', '13', '15', '16', '17'].map(ia => define(ia, true, 6, true, 'date')),
  define('20', true, 2, true),
  define('21', false, 20, false),
  define('240', false, 30, false),
  define('241', false, 30, false),
  define('250', false, 30, false),
  define('251', false, 30, false),
  define('30', true, 8, false),
  ...['310', '320', '330'].map(ia => define(ia, true, 6, true, 'decimals', '012345')),
  define('37', true, 8, false),
  define('400', false, 30, false),
  ...['410', '412', '413', '414'].map(ia => define(ia, true, 13, true, 'check-digit')),
  define('420', false, 20, false),
  define('90', false, 30, false),
  define('9', false, 90, false, 'none', '123456789'),
];

// Two-digit prefixes of predefined length: no separator is needed after the value.
const PREDEFINED = new Set(['00', '01', '02', '03', '04', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20',
  '31', '32', '33', '34', '35', '36', '41']);

const GS = '\u001d';
const AIM_PREFIXES = new Set([']C1', ']e0', ']d2', ']Q3']);
const CHARACTER_SET = /^[0-9A-Za-z!"%&'()*+,\-./:;<=>?_]$/;
const DIGITS = /^[0-9]*$/;
const EDGE_BLANKS = /^[ \t\r\n]+|[ \t\r\n]+$/g;

const NOT_GS1 = 'La lectura no es una cadena GS1';
const EMPTY = 'La lectura está vacía';
const NO_DATA = 'La cadena GS1 no tiene datos';
const GTIN_LENGTHS = new Set([8, 12, 13, 14]);

class Gs1Error extends Error {
  constructor(message: string, readonly notGs1 = false) { super(message); }
}

const definitionOf = (ia: string): Definition | undefined => ia.length < 2 || ia.length > 4 ? undefined
  : DEFINITIONS.find(d => d.family === undefined ? d.prefix === ia
    : ia.length === d.prefix.length + 1 && ia.startsWith(d.prefix) && d.family.includes(ia[d.prefix.length]));

const predefined = (ia: string): boolean => PREDEFINED.has(ia.slice(0, 2));

export function gs1CheckDigit(digits: string): number {
  let sum = 0;
  for (let i = digits.length - 1, weight = 3; i >= 0; i--, weight = 4 - weight) sum += Number(digits[i]) * weight;
  return (10 - sum % 10) % 10;
}

function fullYear(yy: number, referenceYear: number): number {
  const difference = yy - referenceYear % 100;
  const year = referenceYear - referenceYear % 100 + yy;
  if (difference >= 51) return year - 100;
  return difference <= -50 ? year + 100 : year;
}

function parseDate(value: string, today: Date): string | null {
  if (!/^[0-9]{6}$/.test(value)) return null;
  const year = fullYear(Number(value.slice(0, 2)), today.getFullYear());
  const month = Number(value.slice(2, 4));
  if (month < 1 || month > 12) return null;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Number(value.slice(4)) || last;
  if (day > last) return null;
  return `${year}-${value.slice(2, 4)}-${String(day).padStart(2, '0')}`;
}

function verifyCharacters(field: string, value: string): void {
  let position = 1;
  for (const char of value) {
    if (!CHARACTER_SET.test(char)) {
      const printable = char !== ' ' && !/[\p{Cc}\u1680\u2000-\u2006\u2008-\u200a\u2028\u2029\u205f\u3000]/u.test(char);
      const described = printable ? `'${char}'`
        : `U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`;
      throw new Gs1Error(`${field} no admite el carácter ${described} en la posición ${position}; `
        + 'admite el juego de 82 caracteres de GS1');
    }
    position++;
  }
}

function validate(definition: Definition, ia: string, value: string, today: Date): void {
  const field = `(${ia})`;
  if (!value) throw new Gs1Error(`${field} está vacío`);
  if (!definition.numeric) verifyCharacters(field, value);
  else if (!DIGITS.test(value)) throw new Gs1Error(`${field} solo admite dígitos`);
  const unit = definition.numeric ? 'dígitos' : 'caracteres';
  if (definition.fixed && value.length !== definition.length) {
    throw new Gs1Error(`${field} requiere ${definition.length} ${unit}; se recibieron ${value.length}`);
  }
  if (!definition.fixed && value.length > definition.length) {
    throw new Gs1Error(`${field} admite hasta ${definition.length} ${unit}; se recibieron ${value.length}`);
  }
  if (definition.rule === 'check-digit') {
    const expected = gs1CheckDigit(value.slice(0, -1));
    const received = Number(value.slice(-1));
    if (expected !== received) {
      throw new Gs1Error(`El dígito de control de ${field} es ${received} y debería ser ${expected}`);
    }
  }
  if (definition.rule === 'date' && parseDate(value, today) === null) {
    throw new Gs1Error(`${field} no es una fecha AAMMDD válida: ${value}`);
  }
}

function append(elements: ElementoGs1[], ia: string, valor: string, today: Date): void {
  const definition = definitionOf(ia)!;
  validate(definition, ia, valor, today);
  for (const existing of elements) {
    if (existing.ia === ia) throw new Gs1Error(`El identificador de aplicación (${ia}) aparece dos veces`);
    const sameMeasure = definitionOf(existing.ia) === definition && definition.rule === 'decimals';
    const gtinAndContent = (existing.ia === '01' && ia === '02') || (existing.ia === '02' && ia === '01');
    if (sameMeasure || gtinAndContent) {
      const [first, second] = [existing.ia, ia].sort();
      throw new Gs1Error(`(${first}) y (${second}) no pueden ir en la misma cadena`);
    }
  }
  elements.push({ ia, valor });
}

function identify(text: string, from: number): string {
  for (let length = 2; length <= 4 && from + length <= text.length; length++) {
    const candidate = text.slice(from, from + length);
    if (DIGITS.test(candidate) && definitionOf(candidate)) return candidate;
  }
  let end = from;
  while (end < text.length && end < from + 4 && text[end] !== GS) end++;
  throw new Gs1Error(`No se reconoce el identificador de aplicación que empieza por ${text.slice(from, end)}`);
}

function readRaw(text: string, today: Date): ElementoGs1[] {
  const elements: ElementoGs1[] = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] === GS) { i++; continue; }
    const ia = identify(text, i);
    const definition = definitionOf(ia)!;
    i += ia.length;
    const separator = text.indexOf(GS, i);
    let end = separator < 0 ? text.length : separator;
    if (definition.fixed) end = Math.min(end, i + definition.length);
    append(elements, ia, text.slice(i, end), today);
    i = end;
    if (definition.fixed && !predefined(ia) && i < text.length && text[i] !== GS) {
      throw new Gs1Error(`Falta el separador GS después de (${ia})`);
    }
  }
  if (!elements.length) throw new Gs1Error(NO_DATA);
  return elements;
}

// A parenthesis only opens an identifier when it encloses a known one; otherwise it belongs to the value.
function nextIdentifier(text: string, from: number): number {
  for (let j = from; j < text.length; j++) {
    if (text[j] !== '(') continue;
    const close = text.indexOf(')', j);
    if (close < 0) break;
    const candidate = text.slice(j + 1, close);
    if (DIGITS.test(candidate) && definitionOf(candidate)) return j;
  }
  return text.length;
}

function readReadable(text: string, today: Date): ElementoGs1[] {
  const elements: ElementoGs1[] = [];
  let i = 0;
  while (i < text.length) {
    const close = text.indexOf(')', i);
    if (close < 0) throw new Gs1Error('Falta el paréntesis de cierre del identificador de aplicación');
    const ia = text.slice(i + 1, close);
    if (!DIGITS.test(ia) || !definitionOf(ia)) throw new Gs1Error(`Identificador de aplicación no admitido: (${ia})`);
    const end = nextIdentifier(text, close + 1);
    append(elements, ia, text.slice(close + 1, end), today);
    i = end;
  }
  if (!elements.length) throw new Gs1Error(NO_DATA);
  return elements;
}

function decimalText(value: string, scale: number): string {
  const digits = String(Number(value)).padStart(scale + 1, '0');
  return scale ? `${digits.slice(0, -scale)}.${digits.slice(-scale)}` : digits;
}

function toReading(elements: readonly ElementoGs1[], prefix: string | null, today: Date): LecturaGs1 {
  const value = (ia: string): string | undefined => elements.find(e => e.ia === ia)?.valor;
  const date = (ia: string): string | undefined => {
    const raw = value(ia);
    return raw === undefined ? undefined : parseDate(raw, today) ?? undefined;
  };
  const count = (ia: string): number | undefined => {
    const raw = value(ia);
    return raw === undefined ? undefined : Number(raw);
  };
  const weight = elements.find(e => definitionOf(e.ia)?.prefix === '310');
  return {
    prefix,
    elements,
    readable: elements.map(e => `(${e.ia})${e.valor}`).join(''),
    data: elements.map((e, i) => e.ia + e.valor + (i < elements.length - 1 && !predefined(e.ia) ? GS : '')).join(''),
    sscc: value('00'),
    gtin: value('01'),
    contentGtin: value('02'),
    batch: value('10'),
    serial: value('21'),
    expiry: date('17'),
    production: date('11'),
    bestBefore: date('15'),
    quantity: count('30'),
    containedUnits: count('37'),
    netWeightKg: weight && decimalText(weight.valor, Number(weight.ia[3])),
  };
}

function read(raw: string, substitute: string | null, today: Date): LecturaGs1 {
  let text = raw.replace(EDGE_BLANKS, '');
  if (!text) throw new Gs1Error(EMPTY, true);
  if (substitute) text = text.split(substitute).join(GS);
  if (text[0] === ']') {
    const prefix = text.slice(0, 3);
    if (!AIM_PREFIXES.has(prefix)) throw new Gs1Error(NOT_GS1, true);
    return toReading(readRaw(text.slice(3), today), prefix, today);
  }
  if (text[0] === '(') return toReading(readReadable(text.split(' ').join(''), today), null, today);
  if (text.includes(GS)) return toReading(readRaw(text, today), null, today);
  if (!/^0[012]/.test(text)) throw new Gs1Error(NOT_GS1, true);
  try {
    return toReading(readRaw(text, today), null, today);
  } catch {
    throw new Gs1Error(NOT_GS1, true);
  }
}

// `substitute` is the character the reader sends instead of GS.
export function readGs1(raw: string, substitute: string | null = null, today = new Date()): Gs1Result {
  if (substitute && (substitute.length !== 1 || CHARACTER_SET.test(substitute) || substitute <= ' '
    || substitute === ']' || substitute > '~')) {
    throw new Error('El sustituto de GS debe ser un carácter ASCII visible fuera del juego de GS1');
  }
  try {
    return { status: 'ok', reading: read(raw, substitute, today) };
  } catch (error) {
    if (!(error instanceof Gs1Error)) throw error;
    return { status: error.notGs1 ? 'not-gs1' : 'invalid', error: error.message };
  }
}

export function parseGs1(raw: string, substitute: string | null = null, today = new Date()): LecturaGs1 | null {
  const result = readGs1(raw, substitute, today);
  return result.status === 'ok' ? result.reading : null;
}

export function gs1Data({ batch, expiry, quantity, serial }: LecturaGs1): Gs1Data | undefined {
  const data = {
    ...(batch !== undefined && { batch }), ...(expiry !== undefined && { expiry }),
    ...(quantity !== undefined && { quantity }), ...(serial !== undefined && { serial }),
  };
  return Object.keys(data).length ? data : undefined;
}

export function normalizeGtin(code: string): string {
  if (!code) throw new Error('El GTIN es obligatorio');
  if (!DIGITS.test(code)) throw new Error('El GTIN solo admite dígitos');
  if (!GTIN_LENGTHS.has(code.length)) {
    throw new Error(`El GTIN tiene 8, 12, 13 o 14 dígitos; se recibieron ${code.length}`);
  }
  const expected = gs1CheckDigit(code.slice(0, -1));
  const received = Number(code.slice(-1));
  if (expected !== received) {
    throw new Error(`El dígito de control del GTIN es ${received} y debería ser ${expected}`);
  }
  return code.padStart(14, '0');
}

// The code to look a product up with: the GTIN of a GS1 reading, or the reading itself.
export function productCode(raw: string): string {
  return parseGs1(raw)?.gtin ?? raw;
}
