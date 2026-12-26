export const SV_ADDRESS_UI = {
  DEPARTMENT: 'Departamento',
  MUNICIPALITY: 'Municipio',
  DISTRICT: 'Distrito',
  STREET: 'Complemento de dirección',
  DEPARTMENT_PLACEHOLDER: 'Selecciona uno',
  MUNICIPALITY_PLACEHOLDER: 'Selecciona uno',
  DISTRICT_PLACEHOLDER: 'Selecciona uno',
  NEEDS_DEPARTMENT: 'Sin departamento',
  LOADING: 'Cargando la división territorial…',
  LOAD_ERROR: 'No se pudo cargar la división territorial. Los datos guardados se conservan.',
  RETRY: 'Reintentar',
  STALE: (code: string) => `El código guardado (${code}) no es de la división vigente. Elige uno de la lista.`,
} as const;
