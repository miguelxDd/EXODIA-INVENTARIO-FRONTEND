import { PRIMENG_TRANSLATION } from './primeng.constants';
import type { EstadoDiferenciaCuadre, TipoCuadre } from '@core/models';

export const CUADRE_UI = {
  LOAD_ERROR: 'No se pudo cargar el cuadre.', BACK: 'Volver', DONE: 'Registrado.', ACTIONS: 'Acciones',
  TITLE: 'Cuadres', SUBTITLE: 'Compara el adquirente y los auxiliares contra Tesorería.', NEW: 'Nuevo cuadre', CREATE: 'Crear', EMPTY: 'No hay cuadres.',
  NUMBER: 'Número', TYPE: 'Tipo', STATE: 'Estado', FROM: 'Desde', TO: 'Hasta', PERIOD: 'Período contable', RANGE: 'Rango',
  TOTAL_A: 'Total de origen', TOTAL_B: 'Total en libros', DIFFERENCES: 'Diferencias', NO_DIFFERENCES: 'Sin diferencias.',
  REFERENCE: 'Referencia', AMOUNT_A: 'Origen', AMOUNT_B: 'Libros', REASON: 'Motivo', DETAIL: 'Detalle',
  OWN_RUN: 'Ejecutaste este cuadre: lo cierra otra persona.', OWN: 'Es tuyo: aprueba otra persona.',
  RUN: 'Volver a ejecutar', CLOSE: 'Cerrar cuadre', REOPEN: 'Reabrir',
  PROPOSE: 'Proponer', APPROVE: 'Aprobar', REJECT: 'Rechazar', DEFER: 'Diferir',
  TYPES: { ADQUIRENTE: 'Adquirente', AUXILIARES: 'Auxiliares contra mayor' } as Readonly<Record<TipoCuadre, string>>,
  STATES: { EN_REVISION: 'En revisión', CERRADA: 'Cerrado' } as const,
  DIFFERENCE_STATES: { ABIERTA: 'Abierta', PROPUESTA: 'Propuesta', APROBADA: 'Aprobada', DIFERIDA: 'Diferida',
    RESUELTA: 'Resuelta' } as Readonly<Record<EstadoDiferenciaCuadre, string>>,
  DIFFERENCE_TYPES: { NO_REGISTRADA: 'No registrada', MONTO_DISTINTO: 'Monto distinto', SIN_ORIGEN: 'Sin origen',
    SALDO_DISTINTO: 'Saldo distinto', SIN_CHECKPOINT: 'Sin saldo declarado' } as Readonly<Record<string, string>>,
  PERIOD_OPTION: (book: string, from: string) => `${book} · ${PRIMENG_TRANSLATION.monthNames![Number(from.slice(5, 7)) - 1]} ${from.slice(0, 4)}`,
} as const;
