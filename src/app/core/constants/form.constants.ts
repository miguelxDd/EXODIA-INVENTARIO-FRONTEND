export const FORM_UI = {
  ERRORS: {
    CHECK_FIELDS: 'Revisa los campos marcados.',
    REQUIRED: 'Este campo es obligatorio.',
    EMAIL: 'Escribe un correo válido, por ejemplo nombre@empresa.com.',
    MAX_LENGTH: (max: number) => `Usa como máximo ${max} caracteres.`,
    MIN_LENGTH: (min: number) => `Usa al menos ${min} caracteres.`,
    MIN: (min: number) => `El valor mínimo es ${min}.`,
    MAX: (max: number) => `El valor máximo es ${max}.`,
    PATTERN: 'El formato no es válido.',
    INVALID: 'Revisa este campo.',
  },
  LINE: (index: number) => `Línea ${index}`,
  REASON: { LABEL: 'Motivo', REQUIRED: 'Escribe el motivo.', CANCEL: 'Cancelar' },
} as const;
