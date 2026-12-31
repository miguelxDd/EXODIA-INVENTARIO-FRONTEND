import { COBROS_UI, PAGOS_UI } from '@core/constants';
import { ReintegroRequest } from '@core/models';
import { DataField, DataValues } from '@shared/components/data-dialog/data-dialog.component';
import { FundsLookup } from '@core/services/funds-lookup.service';

export function refundFields(funds: FundsLookup, available: number): DataField[] {
  return [
    { key: 'importe', label: COBROS_UI.AMOUNT, type: 'money', required: true, min: 0.01, max: available, value: available },
    { key: 'formaPago', label: COBROS_UI.METHOD, type: 'select', required: true, value: 'EFECTIVO', options: PAGOS_UI.METHODS },
    { key: 'origen', label: COBROS_UI.REFUND_FROM, type: 'select', required: true, value: 'cuenta',
      options: COBROS_UI.ORIGINS.slice(0, 2) },
    { key: 'cuentaFinancieraId', label: COBROS_UI.ACCOUNT, type: 'select', required: true, options: funds.accountOptions(),
      when: v => v['origen'] === 'cuenta' },
    { key: 'puntoVentaId', label: COBROS_UI.REGISTER, type: 'select', required: true, options: funds.registers(),
      when: v => v['origen'] === 'caja' },
    { key: 'motivo', label: COBROS_UI.REFUND_REASON, type: 'textarea', required: true },
  ];
}

export function refundRequest(values: DataValues): ReintegroRequest {
  return {
    importe: values['importe'] as number,
    formaPago: values['formaPago'] as ReintegroRequest['formaPago'],
    cuentaFinancieraId: (values['cuentaFinancieraId'] as number | undefined) ?? null,
    puntoVentaId: (values['puntoVentaId'] as number | undefined) ?? null,
    motivo: values['motivo'] as string,
  };
}
