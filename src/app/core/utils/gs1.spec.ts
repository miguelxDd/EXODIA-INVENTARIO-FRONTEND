import cases from '../../../testing/gs1-casos.json';
import { gs1CheckDigit, gs1Data, normalizeGtin, parseGs1, readGs1 } from './gs1';

interface Case {
  nombre: string;
  entrada: string;
  sustituto?: string;
  gs1: boolean;
  valido: boolean;
  error?: string;
  prefijo?: string | null;
  elementos?: { ia: string; valor: string }[];
  [field: string]: unknown;
}

const FIELDS = {
  legible: 'readable', datos: 'data', gtin: 'gtin', gtinContenido: 'contentGtin', sscc: 'sscc', lote: 'batch',
  serie: 'serial', vencimiento: 'expiry', produccion: 'production', consumoPreferente: 'bestBefore',
  cantidad: 'quantity', unidadesContenidas: 'containedUnits', pesoNetoKg: 'netWeightKg',
} as const;

const [year, month, day] = cases.fechaReferencia.split('-').map(Number);
const TODAY = new Date(year, month - 1, day);

describe('parseGs1 (shared cases with LectorGs1)', () => {
  for (const item of cases.casos as unknown as Case[]) {
    it(item.nombre, () => {
      const result = readGs1(item.entrada, item.sustituto ?? null, TODAY);
      if (!item.gs1 || !item.valido) {
        expect(result).toEqual({ status: item.gs1 ? 'invalid' : 'not-gs1', error: item.error! });
        expect(parseGs1(item.entrada, item.sustituto ?? null, TODAY)).toBeNull();
        return;
      }
      if (result.status !== 'ok') {
        fail(result.error);
        return;
      }
      const { reading } = result;
      expect(reading.elements).toEqual(item.elementos!);
      expect(reading.prefix).toBe(item.prefijo ?? null);
      for (const [source, field] of Object.entries(FIELDS)) {
        expect(reading[field]).withContext(source).toEqual(item[source] as never);
      }
      expect(parseGs1(reading.readable, null, TODAY)?.elements).toEqual(item.elementos!);
    });
  }

  for (const item of cases.gtin) {
    it(`normalizes the GTIN ${item.entrada}`, () => {
      if (!item.valido) {
        expect(() => normalizeGtin(item.entrada)).toThrowError(item.error!);
        return;
      }
      expect(normalizeGtin(item.entrada)).toBe(item.gtin14!);
      expect(Number(normalizeGtin(item.entrada)[0])).toBe(item.indicador!);
    });
  }

  for (const item of cases.extraerGtin) {
    it(`finds the GTIN of ${item.entrada}`, () => {
      const code = parseGs1(item.entrada)?.gtin ?? item.entrada;
      let gtin: string | null = null;
      try { gtin = normalizeGtin(code); } catch { gtin = null; }
      expect(gtin).toBe(item.gtin14);
    });
  }

  it('reads every valid SSCC of the shared cases', () => {
    for (const item of cases.sscc.filter(s => s.valido)) {
      expect(parseGs1(`(00)${item.sscc}`)?.sscc).toBe(item.sscc);
      expect(gs1CheckDigit(item.sscc!.slice(0, -1))).toBe(Number(item.sscc!.slice(-1)));
    }
  });

  it('rejects a substitute that belongs to the GS1 character set', () => {
    expect(() => readGs1('(10)A', 'A')).toThrowError(/sustituto/);
  });

  it('keeps only the data a document can use', () => {
    expect(gs1Data(parseGs1('(01)07501234567893(10)A12')!)).toEqual({ batch: 'A12' });
    expect(gs1Data(parseGs1('(01)07501234567893')!)).toBeUndefined();
  });
});
