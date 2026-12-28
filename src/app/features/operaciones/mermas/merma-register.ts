import { EvaluacionMerma } from '@core/models';

export type MermaMode = 'apartar' | 'baja';

/** With the company's rule on, only what is already set apart can be written off. */
export function allowedModes(evaluation: EvaluacionMerma): readonly MermaMode[] {
  if (!evaluation.exigeApartar) return ['baja', 'apartar'];
  return evaluation.pendienteApartado > 0 ? ['baja', 'apartar'] : ['apartar'];
}

export function maxQuantity(evaluation: EvaluacionMerma, mode: MermaMode): number {
  if (mode === 'apartar') return Math.max(evaluation.disponible - evaluation.pendienteApartado, 0);
  return evaluation.exigeApartar ? Math.min(evaluation.pendienteApartado, evaluation.disponible) : evaluation.disponible;
}
