import { formatAmount } from '@core/utils/format-money';

export interface DatosHecho {
  importes: { nombre: string; valor: string }[];
  atributos: { nombre: string; valor: string }[];
  tercero: string | null;
  concepto: string | null;
}

/** Only what a person can read: the ids carried by the event stay out of the screen. */
export function readFactData(raw: string | null): DatosHecho {
  let data: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(raw ?? '{}');
    if (parsed && typeof parsed === 'object') data = parsed as Record<string, unknown>;
  } catch {
    // Unreadable data shows as empty.
  }
  const entries = (value: unknown) => value && typeof value === 'object' ? Object.entries(value as Record<string, unknown>) : [];
  const party = data['tercero'] as { codigo?: string; nombre?: string } | undefined;
  return {
    importes: entries(data['importes']).map(([nombre, valor]) => ({ nombre, valor: `$${formatAmount(Number(valor))}` })),
    atributos: entries(data['atributos']).filter(([nombre]) => !/Id$/.test(nombre)).map(([nombre, valor]) => ({ nombre, valor: String(valor) })),
    tercero: party?.nombre ? [party.codigo, party.nombre].filter(Boolean).join(' · ') : null,
    concepto: typeof data['concepto'] === 'string' ? data['concepto'] : null,
  };
}
