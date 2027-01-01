import type { EstadoMovimiento, EstadoTransferencia, TipoCuentaFinanciera, TipoMovimientoManual } from '@core/models';

export const TESORERIA_UI = {
  LOAD_ERROR: 'No se pudo cargar la información de Tesorería.',
  BACK: 'Volver',
  CODE: 'Código', NAME: 'Nombre', TYPE: 'Tipo', BANK: 'Banco', DIGITS: 'Últimos 4 dígitos', BRANCH: 'Sucursal',
  OVERDRAFT: 'Sobregiro permitido', BALANCE: 'Saldo', STATE: 'Estado', ACTIVE: 'Activa', INACTIVE: 'Inactiva',
  ACCOUNT: 'Cuenta', DATE: 'Fecha', AMOUNT: 'Importe', CONCEPT: 'Concepto', NUMBER: 'Número', REFERENCE: 'Referencia bancaria',
  PARTY: 'Tercero', REASON: 'Motivo', SAVE: 'Guardar', DONE: 'Registrado.', SAVED: 'Cambios guardados.',
  APPROVE: 'Aprobar', REJECT: 'Rechazar', APPROVED: 'Aprobado.', REJECTED: 'Rechazado.',
  OWN: 'Lo registraste tú: aprueba otra persona.',
  ALL_STATES: 'Todos los estados', ALL_ACCOUNTS: 'Todas las cuentas',
  ACTIONS: 'Acciones',
  ACCOUNTS: {
    TITLE: 'Cuentas financieras', SUBTITLE: 'Bancos, caja general y adquirentes, con su saldo.', NEW: 'Nueva cuenta',
    EDIT: (code: string) => `Editar ${code}`, DETAIL: (code: string) => `Ver saldo de ${code}`,
    POLICY: 'Aprobaciones y cierre', POLICY_HELP: 'Los egresos desde este importe los aprueba otra persona.',
    POLICY_HELP_EXEMPT: 'Los egresos desde este importe necesitan aprobación.',
    THRESHOLD: 'Pide aprobación desde', CLOSED_UNTIL: 'Cerrado hasta', EMPTY: 'Todavía no hay cuentas.',
    PENDING_OUT: 'Salidas por aprobar', AVAILABLE: 'Disponible', IN_TRANSIT: 'En tránsito por recibir',
    BALANCE_OF: (name: string) => `Saldo de ${name}`,
    TYPES: { BANCO: 'Banco', CAJA_GENERAL: 'Caja general', ADQUIRENTE: 'Adquirente' } as Readonly<Record<TipoCuentaFinanciera, string>>,
  },
  MOVEMENTS: {
    TITLE: 'Movimientos', SUBTITLE: 'Entradas y salidas de cada cuenta.', NEW: 'Registrar movimiento', REVERT: 'Revertir',
    REVERTED: 'Movimiento revertido.', EMPTY: 'No hay movimientos.',
    STATES: {
      PENDIENTE_APROBACION: 'Por aprobar', CONFIRMADO: 'Confirmado', RECHAZADO: 'Rechazado', REVERTIDO: 'Revertido',
    } as Readonly<Record<EstadoMovimiento, string>>,
    TYPES: {
      SALDO_INICIAL: 'Saldo inicial', INGRESO: 'Ingreso', INTERES: 'Interés ganado', EGRESO: 'Egreso', COMISION: 'Comisión bancaria',
    } as Readonly<Record<TipoMovimientoManual, string>>,
  },
  TRANSFERS: {
    TITLE: 'Transferencias', SUBTITLE: 'Dinero entre cuentas propias: se aprueba, sale y se confirma al llegar.',
    NEW: 'Nueva transferencia', FROM: 'Desde', TO: 'Hacia', CONFIRM: 'Confirmar recepción', CONFIRMED: 'Recepción confirmada.',
    RECEIVED_ON: 'Fecha de recepción', EMPTY: 'No hay transferencias.', SAME: 'Elige dos cuentas distintas.',
    STATES: {
      PENDIENTE_APROBACION: 'Por aprobar', EN_TRANSITO: 'En tránsito', LIQUIDADA: 'Liquidada', RECHAZADA: 'Rechazada',
    } as Readonly<Record<EstadoTransferencia, string>>,
  },
  RECONCILIATION: {
    TITLE: 'Conciliación bancaria', SUBTITLE: 'Extractos del banco contra lo registrado.', CHOOSE: 'Elige una cuenta para ver sus extractos.',
    IMPORT: 'Importar extracto', FILE: 'Archivo CSV (fecha,referencia,descripcion,monto)', NO_FILE: 'Elige el archivo del extracto.',
    BIG_FILE: 'El archivo supera los 500 000 caracteres: divídelo por fechas.', OPENING: 'Saldo inicial del extracto',
    CLOSING: 'Saldo final del extracto', EMPTY: 'Esta cuenta no tiene extractos.', LINES: 'Líneas', IMPORTED: 'Importado',
    SKIPPED: (count: number) => `${count} líneas ya estaban importadas y se omitieron.`,
    PENDING: (count: number) => `${count} sin conciliar`, AUTO: 'Conciliar automáticamente', MATCHED: 'Conciliación terminada.',
    DESCRIPTION: 'Descripción', MATCH: 'Conciliación', UNMATCHED: 'Sin conciliar',
    MATCHES: { AUTOMATICA: 'Automática', MANUAL: 'Manual', AJUSTE: 'Ajuste' } as const,
    PENDING_ADJUSTMENT: 'Ajuste por aprobar',
    LINK: (row: number) => `Conciliar la línea ${row}`, UNLINK: (row: number) => `Deshacer la línea ${row}`,
    ADJUST: (row: number) => `Proponer ajuste de la línea ${row}`, PROPOSED: 'Ajuste propuesto: queda por aprobar en Movimientos.',
    MOVEMENT: 'Movimiento registrado', ONLY_BOOKS: 'Registrado pero no está en el banco',
    ALL_IN_BANK: 'Todo lo registrado está en el banco.',
    OPTION: (number: string, date: string, amount: string, concept: string) => `${number} · ${date} · ${amount} · ${concept}`,
  },
} as const;
