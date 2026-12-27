import { VENTAS_UI } from '@core/constants';
import { PreparacionLinea } from '@core/models';

export interface LineIssue {
  readonly severity: 'error' | 'info';
  readonly text: string;
  readonly blocksConfirm: boolean;
}

const blocking = (text: string): LineIssue => ({ severity: 'error', text, blocksConfirm: true });
const note = (text: string): LineIssue => ({ severity: 'info', text, blocksConfirm: false });

// What the line already knows will make confirming or dispatching fail.
export const lineIssues = (data: PreparacionLinea, requestedBase: number | null): LineIssue[] => {
  const ui = VENTAS_UI.LINE;
  const issues: LineIssue[] = [];
  if (!data.activo) issues.push(blocking(ui.INACTIVE));
  if (data.existencias !== null) {
    if (data.existencias <= 0) issues.push(blocking(ui.NO_STOCK));
    else if ((requestedBase ?? 0) > data.existencias) issues.push(blocking(ui.SHORT_STOCK(data.existencias)));
  }
  if (data.manejaLote) issues.push(note(ui.LOT));
  return issues;
};
