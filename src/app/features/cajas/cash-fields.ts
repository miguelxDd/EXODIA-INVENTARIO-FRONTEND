import { CAJAS_UI } from '@core/constants';
import type { TipoCuentaFinanciera } from '@core/models';
import type { FundsLookup } from '@core/services/funds-lookup.service';
import type { DataField } from '@shared/components/data-dialog/data-dialog.component';

export function accountOptions(funds: FundsLookup, type: TipoCuentaFinanciera) {
  return funds.accounts().filter(a => a.activa && a.tipo === type).map(a => ({ value: a.id, label: `${a.codigo} · ${a.nombre}` }));
}

/** The one option there is comes preselected. */
export const only = (options: readonly { value: number }[]) => options.length === 1 ? options[0].value : undefined;

/** Fields to take cash out of a shift, to a general cash box or to the bank. */
export function cashOutFields(action: 'withdraw' | 'deposit', funds: FundsLookup): DataField[] {
  const ui = CAJAS_UI.SHIFT;
  const amount: DataField = { key: 'importe', label: CAJAS_UI.AMOUNT, type: 'money', required: true, min: 0.01 };
  const concept: DataField = { key: 'concepto', label: CAJAS_UI.CONCEPT, type: 'text', required: true, maxLength: 250 };
  if (action === 'withdraw') {
    const boxes = accountOptions(funds, 'CAJA_GENERAL');
    return [{ key: 'cuentaCajaId', label: ui.CASH_TARGET, type: 'select', required: true, options: boxes, value: only(boxes) },
      amount, concept];
  }
  const banks = accountOptions(funds, 'BANCO');
  return [{ key: 'cuentaBancoId', label: ui.BANK_TARGET, type: 'select', required: true, options: banks, value: only(banks) }, amount,
    { key: 'referencia', label: ui.REFERENCE, type: 'text', maxLength: 60 }, concept];
}
