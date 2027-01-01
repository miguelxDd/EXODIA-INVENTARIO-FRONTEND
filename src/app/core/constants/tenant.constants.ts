import type { EstadoEmpresa } from '@core/models/tenant.model';

export const DEFAULT_BRAND = { name: 'EXODIA', icon: 'favicon.ico', color: '#4f46e5' } as const;

export const LOGIN_UI = {
  TITLE: 'Iniciar sesión',
  PAGE: 'Iniciar sesión',
  HINT: 'Usa la cuenta que te asignó tu empresa.',
  HINT_COMPANY: (company: string) => `Entra con tu cuenta de ${company}.`,
  USERNAME: 'Usuario',
  USERNAME_REQUIRED: 'Escribe tu usuario.',
  PASSWORD: 'Contraseña',
  PASSWORD_REQUIRED: 'Escribe tu contraseña.',
  SHOW_PASSWORD: 'Mostrar contraseña',
  HIDE_PASSWORD: 'Ocultar contraseña',
  REMEMBER: 'Recordar mi usuario en este equipo',
  SUBMIT: 'Entrar',
  TAGLINE: 'Inventario, compras, ventas y finanzas en un solo lugar.',
  TAGLINE_COMPANY: 'Gestión empresarial de EXODIA ERP.',
  LOGO_ALT: (company: string) => `Logo de ${company}`,
  POWERED: 'Con la tecnología de EXODIA ERP',
  UNKNOWN_TENANT: (subdomain: string) =>
    `No encontramos una empresa en «${subdomain}». Revisa la dirección o entra con tu cuenta habitual.`,
  NOT_MEMBER: (company: string) =>
    `Tu cuenta no tiene acceso a ${company}. Entraste a tu empresa habitual.`,
  NOT_ENTERED: (company: string) =>
    `No se pudo abrir ${company}. Entraste a tu empresa habitual; puedes cambiar desde la barra superior.`,
} as const;

export const COMPANY_STATE: Readonly<Record<EstadoEmpresa, { label: string; severity: 'success' | 'warn' | 'danger' }>> = {
  ACTIVA: { label: 'Activa', severity: 'success' },
  SUSPENDIDA: { label: 'Suspendida', severity: 'warn' },
  BAJA: { label: 'De baja', severity: 'danger' },
};

export const FIRST_STEPS_UI = {
  TITLE: 'Primeros pasos',
  SUBTITLE: 'Lo que le falta a la empresa para operar.',
  DONE: 'La empresa ya tiene todo lo necesario.',
  PROGRESS: (done: number, total: number) => `${done} de ${total} completos`,
  LOADING: 'Comprobando la configuración…',
  LOAD_ERROR: 'No se pudieron comprobar los primeros pasos.',
  RETRY: 'Reintentar',
  SHOW: 'Mostrar la lista',
  HIDE: 'Ocultar la lista',
  STATES: { COMPLETO: 'Completo', PENDIENTE: 'Pendiente', DESCONOCIDO: 'Sin comprobar' },
  OPEN_NAMED: (title: string) => `Abrir: ${title}`,
  OPEN: 'Abrir',
} as const;

export const READ_ONLY_UI = {
  SUSPENDED: 'La empresa está suspendida: puedes consultar y descargar reportes, pero no registrar ni modificar nada. Contacta al operador de la plataforma.',
  CLOSED: 'La empresa está dada de baja: solo puedes consultar su información.',
  GENERIC: 'Estás en modo de solo lectura: puedes consultar, pero no registrar ni modificar nada.',
} as const;

export const SWITCHER_UI = {
  TITLE: 'Cambiar de empresa',
  HINT: 'Elige la empresa en la que quieres trabajar. Lo que no hayas guardado se perderá.',
  LOADING: 'Cargando tus empresas…',
  LOAD_ERROR: 'No se pudieron cargar tus empresas.',
  RETRY: 'Reintentar',
  LIST: 'Tus empresas',
  EMPTY: 'No perteneces a ninguna otra empresa.',
  CURRENT: 'Actual',
  LAST: 'Última usada',
  READ_ONLY: 'Solo lectura',
  NEEDS_PASSWORD: 'Pide contraseña',
  NOT_ACCESSIBLE: 'No se puede entrar en este momento.',
  UNNAMED: (position: number) => `Empresa ${position} (nombre no disponible)`,
  PASSWORD_HINT: (company: string) => `${company} pide tu contraseña para entrar.`,
  PASSWORD: 'Contraseña',
  PASSWORD_REQUIRED: 'Escribe tu contraseña.',
  BACK: 'Elegir otra',
  SUBMIT: 'Entrar',
  CLOSE: 'Cancelar',
  ENTER: (company: string) => `Entrar en ${company}`,
  ERRORS: {
    'ACC-062': 'Esa empresa está suspendida.',
    'ACC-063': 'Esa empresa está dada de baja.',
    'ACC-064': 'Ya estás trabajando en esa empresa.',
    'ACC-065': 'Ya no tienes acceso a esa empresa.',
    'ACC-012': 'Cambiaste de empresa demasiadas veces seguidas. Espera unos minutos.',
  } as Readonly<Record<string, string>>,
  FAILED: 'No se pudo cambiar de empresa. Inténtalo de nuevo.',
} as const;
