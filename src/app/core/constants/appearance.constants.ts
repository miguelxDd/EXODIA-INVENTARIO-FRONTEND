import type { AparienciaResponse, Densidad, Redondeo } from '@core/models';

export const APPEARANCE_DEFAULTS: AparienciaResponse = {
  usarColoresMarca: false,
  colorPrimario: null,
  colorSecundario: null,
  colorPrimarioEfectivo: null,
  colorSecundarioEfectivo: null,
  modoColor: 'SISTEMA',
  densidad: 'COMODA',
  redondeo: 'MEDIO',
  navegacion: 'LATERAL',
  menuColapsado: false,
  tieneLogo: false,
  version: 0,
};

export const APPEARANCE_RADIUS: Readonly<Record<Redondeo, Readonly<Record<'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl', string>>>> = {
  NINGUNO: { none: '0', xs: '0', sm: '0', md: '0', lg: '0', xl: '0' },
  SUAVE: { none: '0', xs: '1px', sm: '2px', md: '4px', lg: '6px', xl: '8px' },
  MEDIO: { none: '0', xs: '2px', sm: '4px', md: '6px', lg: '8px', xl: '12px' },
  AMPLIO: { none: '0', xs: '4px', sm: '8px', md: '12px', lg: '16px', xl: '24px' },
};

export const APPEARANCE_DENSITY: Readonly<Record<Densidad, { readonly field: { readonly x: string; readonly y: string }; readonly cell: string }>> = {
  COMODA: { field: { x: '0.75rem', y: '0.5rem' }, cell: '0.75rem 1rem' },
  COMPACTA: { field: { x: '0.625rem', y: '0.3rem' }, cell: '0.4rem 0.75rem' },
};
