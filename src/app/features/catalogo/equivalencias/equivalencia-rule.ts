import { EquivalenciaUnidadResponse, OperacionEquivalencia, UnidadResponse } from '@core/models';
import { formatQuantity } from '@core/utils/format-quantity';

type Unit = Pick<UnidadResponse, 'nombre' | 'abreviatura' | 'codigo'>;

export const unitName = (unit: Unit): string =>
  unit.abreviatura && unit.abreviatura !== unit.nombre ? `${unit.nombre} (${unit.abreviatura})` : unit.nombre;

// «Multiplicar»: 1 origin = factor destination. «Dividir»: factor origin = 1 destination.
export function ruleSentence(origin: Unit, target: Unit, factor: number, operation: OperacionEquivalencia): string {
  const short = (unit: Unit) => unit.abreviatura || unit.codigo;
  const amount = formatQuantity(factor, 0, 6);
  return operation === 'MULTIPLICAR'
    ? `1 ${origin.nombre} = ${amount} ${short(target)}`
    : `${amount} ${short(origin)} = 1 ${target.nombre}`;
}

export const samePair = (a: EquivalenciaUnidadResponse, b: EquivalenciaUnidadResponse): boolean =>
  (a.unidadOrigenId === b.unidadOrigenId && a.unidadDestinoId === b.unidadDestinoId)
  || (a.unidadOrigenId === b.unidadDestinoId && a.unidadDestinoId === b.unidadOrigenId);
