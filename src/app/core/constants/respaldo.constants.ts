import { DTE_TYPE_LABELS } from './facturacion.constants';

const DOCUMENT_TYPES: Readonly<Record<string, string>> = {
  ...DTE_TYPE_LABELS,
  '08': 'Comprobante de liquidación',
  '09': 'Documento contable de liquidación',
};

export const RESPALDO_UI = {
  HEADING: 'Documento de respaldo',
  HINT: 'Art. 142-A: anota el documento que respalda el movimiento. Si lo dejas vacío, el registro de control lo marca como interno.',
  TYPE: 'Tipo de documento',
  TYPE_PLACEHOLDER: 'Sin documento',
  NUMBER: 'Número de documento',
  NUMBER_HINT: 'Número de control o código de generación.',
  DATE: 'Fecha del documento',
  PARTY: 'Cliente o proveedor relacionado',
  REQUIRED: 'Completa el tipo, el número y la fecha del documento.',
  TYPES: [
    ...Object.keys(DOCUMENT_TYPES).sort().map(code => ({ value: code, label: `${code} · ${DOCUMENT_TYPES[code]}` })),
    { value: 'DM', label: 'DM · Declaración de mercancías (importación)' },
    { value: 'INTERNO', label: 'INTERNO · Documento interno' },
  ],
  ATTACH: 'Adjuntar documento',
  ATTACH_TITLE: (number: string) => `Documento de ${number}`,
  ATTACH_HELP: 'Se adjunta una sola vez: después no se puede cambiar por otro.',
  ATTACH_SUCCESS: (number: string) => `El documento quedó adjunto a ${number}.`,
  ATTACH_ERROR: 'No se pudo adjuntar el documento. Revisa los datos e intenta de nuevo.',
  CANCEL: 'Cancelar',
} as const;
