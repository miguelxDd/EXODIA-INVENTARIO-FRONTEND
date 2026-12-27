import { ActualizarLoteRequest, LoteResponse } from '@core/models';

/** State and notes go as before; number and expiry only when corrected, and then with their reason. */
export function lotChange(
  value: { estado: string; notas: string; numeroLote: string; fechaVencimiento: string; motivo: string },
  lot: LoteResponse,
): ActualizarLoteRequest {
  const numero = value.numeroLote.trim();
  const numeroLote = numero !== lot.numeroLote ? numero : undefined;
  const fechaVencimiento = value.fechaVencimiento && value.fechaVencimiento !== lot.fechaVencimiento ? value.fechaVencimiento : undefined;
  return {
    // Consumed and expired lots keep their state: the server only accepts the three editable ones.
    estado: ['ACTIVO', 'CUARENTENA', 'BLOQUEADO'].includes(value.estado) ? value.estado : undefined,
    notas: value.notas || undefined,
    numeroLote,
    fechaVencimiento,
    motivo: numeroLote || fechaVencimiento ? value.motivo.trim() || undefined : undefined,
  };
}
