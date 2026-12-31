import type { ClaseConsolidada, EstadoEliminacion, MetodoConsolidacion } from '@core/models/consolidacion.model';

export const METODO_CONSOLIDACION: Readonly<Record<MetodoConsolidacion, string>> = {
  INTEGRAL: 'Integral', PROPORCIONAL: 'Proporcional',
};

export const ELIMINACION_ESTADO: Readonly<Record<EstadoEliminacion, string>> = {
  PROPUESTA: 'Propuesta', APROBADA: 'Aprobada', RECHAZADA: 'Rechazada',
};

export const ELIMINACION_SEVERITY = { PROPUESTA: 'warn', APROBADA: 'success', RECHAZADA: 'contrast' } as const;

export const CLASE_CONSOLIDADA: Readonly<Record<ClaseConsolidada, string>> = {
  ACTIVO: 'Activo', PASIVO: 'Pasivo', PATRIMONIO: 'Patrimonio', INGRESO: 'Ingreso', COSTO: 'Costo', GASTO: 'Gasto',
};

export const TOTALES_CONSOLIDADOS = [
  { key: 'activo', label: 'Activo' }, { key: 'pasivo', label: 'Pasivo' }, { key: 'patrimonio', label: 'Patrimonio' },
  { key: 'participacionNoControladora', label: 'Participación no controladora' }, { key: 'ingresos', label: 'Ingresos' },
  { key: 'costos', label: 'Costos' }, { key: 'gastos', label: 'Gastos' }, { key: 'resultado', label: 'Resultado' },
  { key: 'resultadoNoControlador', label: 'Resultado no controlador' }, { key: 'descuadre', label: 'Descuadre' },
] as const;

export const CONSOLIDACION_UI = {
  TITLE: 'Consolidación financiera',
  SUBTITLE: 'Grupos de empresas, eliminaciones intercompañía y estados consolidados.',
  NEW: 'Nuevo grupo',
  CODE: 'Código', NAME: 'Nombre', COMMON_PLAN: 'Plan de cuentas común',
  COMMON_PLAN_HINT: 'Las cuentas sin mapeo pasan con su mismo código.',
  COMPANIES: 'Empresas', EMPTY: 'Todavía no hay grupos.',
  LOAD_ERROR: 'No se pudo cargar la consolidación.', ACTION_ERROR: 'No se pudo completar la acción.',
  SAVE: 'Guardar', CANCEL: 'Cancelar', BACK: 'Volver', CONFIRM: 'Confirmar',
  PERIOD: 'Período',
  SECTION: 'Sección',
  SECTIONS: [
    { value: 'consolidado', label: 'Consolidado' }, { value: 'eliminaciones', label: 'Eliminaciones' },
    { value: 'perimetro', label: 'Perímetro' }, { value: 'mapeos', label: 'Mapeo de cuentas' },
    { value: 'envios', label: 'Envíos' }, { value: 'publicaciones', label: 'Publicaciones' },
  ],
  MEMBERS: {
    COMPANY: 'Empresa', SHARE: 'Participación (%)', METHOD: 'Método', ADD: 'Guardar empresa', REMOVE: (n: string) => `Quitar ${n}`,
    REMOVE_CONFIRM: (n: string) => `¿Quitar a ${n} del grupo?`, EDIT: (n: string) => `Editar ${n}`,
    HINT: 'Solo aparecen las empresas a las que tu cuenta pertenece.', EMPTY: 'El grupo todavía no tiene empresas.',
    COMPANIES_ERROR: 'No se pudieron cargar tus empresas.', SAVED: 'Empresa guardada.', REMOVED: 'Empresa quitada.',
  },
  MAPPINGS: {
    COMPANY: 'Empresa', LOCAL: 'Cuenta local', GROUP: 'Cuenta del grupo', GROUP_NAME: 'Nombre en el grupo',
    COUNTERPART: 'Contraparte intercompañía', NONE: 'Ninguna', ADD: 'Agregar mapeo', REMOVE: (c: string) => `Quitar el mapeo de ${c}`,
    SAVE: 'Guardar mapeo', SAVED: 'Mapeo guardado.', EMPTY: 'Sin mapeos.', REPEATED: 'Hay una cuenta local repetida para la misma empresa.',
    LOCAL_HINT: 'Escribe o elige el código de la cuenta en el plan de esa empresa. Las sugerencias son de la empresa activa.',
  },
  SENDS: {
    EMPTY: 'No hay balanzas enviadas para ese período.', REVISION: 'Revisión', ACCOUNTS: 'Cuentas', SENT: 'Enviada',
  },
  MEMBER_SEND: {
    TITLE: 'Enviar mi balanza', SUBTITLE: 'Cada empresa envía la suya con su propia sesión: nadie lee la contabilidad de otra.',
    GROUP: 'Grupo', BOOK: 'Libro contable', SEND: 'Enviar balanza', EMPTY: 'Tu empresa no participa en ningún grupo.',
    SENT: (n: number, rev: number) => `Balanza enviada: ${n} cuentas, revisión ${rev}.`,
  },
  VIEW: {
    PENDING: 'Falta para publicar', PUBLISH: 'Publicar', PUBLISHED: (n: number) => `Publicación número ${n}.`,
    PUBLISH_CONFIRM: 'Los estados quedan congelados en el libro consolidado.',
    ACCOUNT: 'Cuenta', CLASS: 'Clase', AGGREGATE: 'Agregado', ELIMINATIONS: 'Eliminaciones', CONSOLIDATED: 'Consolidado',
    TOTALS: 'Totales', EMPTY: 'No hay balanzas enviadas para ese período.',
  },
  ELIMINATIONS: {
    PROPOSE: 'Proponer automáticas', NEW: 'Eliminación manual', DESCRIPTION: 'Descripción', ACCOUNT: 'Cuenta del grupo',
    CLASS: 'Clase', DEBIT: 'Debe', CREDIT: 'Haber', ADD_LINE: 'Agregar línea', REMOVE_LINE: (n: number) => `Quitar la línea ${n}`,
    UNBALANCED: 'El Debe debe igualar al Haber y ser mayor que cero.',
    APPROVE: 'Aprobar', REJECT: 'Rechazar', APPROVED: 'Eliminación aprobada.', REJECTED: 'Eliminación rechazada.',
    CREATED: 'Eliminación creada.', PROPOSED: (n: number) => (n === 0 ? 'No hay eliminaciones nuevas que proponer.' : `${n} eliminaciones propuestas.`),
    OUTDATED: 'Desactualizada', AUTOMATIC: 'Automática', MANUAL: 'Manual', EMPTY: 'No hay eliminaciones en ese período.',
    DIFFERENCES: 'Diferencias intercompañía', DIFFERENCES_HELP: 'Lo que las empresas se deben o facturaron no coincide: no se propone eliminación.',
    DIFFERENCE: 'Diferencia', PAIR: 'Empresas', KIND: 'Tipo',
    INTERCOMPANY: (a: string, b: string, kind: string) => `Intercompañía ${a} - ${b} · ${kind}`,
  },
  PUBLICATIONS: {
    NUMBER: 'Número', PUBLISHED: 'Publicada', EMPTY: 'Todavía no hay publicaciones.', VIEW: 'Ver',
    VIEW_ARIA: (n: number) => `Ver la publicación ${n}`, TITLE: (n: number, p: string) => `Publicación ${n} · ${p}`,
  },
} as const;
