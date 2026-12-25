export const DOCUMENT_ID_TYPES: { label: string; value: string }[] = [
  { label: 'NIT', value: '36' },
  { label: 'DUI', value: '13' },
  { label: 'Carné de residente', value: '02' },
  { label: 'Pasaporte', value: '03' },
  { label: 'Otro', value: '37' },
];

export const CANCELLATION_TYPES: { label: string; value: number }[] = [
  { label: 'Error en la información (requiere documento de reemplazo)', value: 1 },
  { label: 'Rescindir la operación', value: 2 },
  { label: 'Otro motivo', value: 3 },
];

export const MH_ENVIRONMENTS: { label: string; value: string }[] = [
  { label: 'Pruebas (00)', value: '00' },
  { label: 'Producción (01)', value: '01' },
];
