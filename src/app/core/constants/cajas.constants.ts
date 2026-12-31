import type { EstadoReposicion, EstadoTurno, EstadoVale } from '@core/models';

export const CAJAS_UI = {
  LOAD_ERROR: 'No se pudo cargar la información de Cajas.',
  BACK: 'Volver', DONE: 'Registrado.', APPROVE: 'Aprobar', REJECT: 'Rechazar', APPROVED: 'Aprobado.', REJECTED: 'Rechazado.',
  OWN: 'Es tuyo: aprueba otra persona.', ACTIONS: 'Acciones', STATE: 'Estado', AMOUNT: 'Importe', CONCEPT: 'Concepto',
  REASON: 'Motivo', NUMBER: 'Número', DATE: 'Fecha', BRANCH: 'Sucursal', ACCOUNT: 'Cuenta', CODE: 'Código', NAME: 'Nombre',
  SHIFT: {
    TITLE: 'Mi turno', SUBTITLE: 'Abre la caja, registra entradas y salidas y cierra contando el efectivo.',
    REGISTER: 'Punto de venta', FUND: 'Fondo inicial', CASH_ACCOUNT: 'Caja general de donde sale el fondo',
    OPEN: 'Abrir turno', NONE: 'No tienes un turno abierto.', OPENED_AT: 'Abierto',
    ENTRY: 'Registrar entrada', WITHDRAW: 'Retirar efectivo', DEPOSIT: 'Depositar al banco', COUNT: 'Arquear y cerrar',
    COUNT_HELP: 'Cuenta el efectivo y escribe cuántos billetes y monedas hay de cada valor. No verás lo esperado.',
    ENTRY_TYPES: { VENTA_CONTADO: 'Venta de contado', COBRO: 'Cobro', INGRESO: 'Otro ingreso' } as const,
    METHOD: 'Medio', METHODS: { EFECTIVO: 'Efectivo', TARJETA: 'Tarjeta', TRANSFERENCIA: 'Transferencia', CHEQUE: 'Cheque' } as const,
    DOCUMENT: 'Documento', CASH_TARGET: 'Caja general', BANK_TARGET: 'Cuenta de banco', REFERENCE: 'Referencia',
    DENOMINATION: (value: string) => `Billetes o monedas de $${value}`,
    PENDING: 'El arqueo tiene una diferencia: debe aprobarla un supervisor.',
  },
  SHIFTS: {
    TITLE: 'Turnos de caja', SUBTITLE: 'Turnos abiertos y cerrados, con sus movimientos y diferencias.', EMPTY: 'No hay turnos.',
    ALL_STATES: 'Todos los estados', DETAIL: (number: string) => `Turno ${number}`, CASHIER: 'Cajero', EXPECTED: 'Esperado',
    COUNTED: 'Contado', DIFFERENCE: 'Diferencia', MOVEMENTS: 'Movimientos', COUNTS: 'Arqueos', NO_MOVEMENTS: 'Sin movimientos.',
    NO_COUNTS: 'Todavía no se ha arqueado.', DIFFERENCE_REASON: 'Motivo de la diferencia',
    STATES: { ABIERTO: 'Abierto', EN_APROBACION: 'Por aprobar', CERRADO: 'Cerrado' } as Readonly<Record<EstadoTurno, string>>,
  },
  PETTY: {
    TITLE: 'Caja chica', SUBTITLE: 'Fondos fijos, vales y reposiciones.', NEW: 'Nuevo fondo', EDIT: 'Editar fondo', CREATE: 'Crear', SAVE: 'Guardar',
    FIXED: 'Monto fijo', LIMIT: 'Límite por vale', BALANCE: 'Saldo', ACTIVE: 'Activo', INACTIVE: 'Inactivo', EMPTY: 'No hay fondos.',
    VOUCHERS: 'Vales', NEW_VOUCHER: 'Registrar vale', PAYEE: 'Entregado a', PROOF: 'Comprobante', NO_VOUCHERS: 'No hay vales.',
    REPLENISH: 'Pedir reposición', REPLENISHMENTS: 'Reposiciones', NO_REPLENISHMENTS: 'No hay reposiciones.',
    PAY_FROM: 'Cuenta que repone',
    STATES: { PENDIENTE: 'Por aprobar', APROBADO: 'Aprobado', RECHAZADO: 'Rechazado',
      APROBADA: 'Aprobada', RECHAZADA: 'Rechazada' } as Readonly<Record<EstadoVale | EstadoReposicion, string>>,
  },
} as const;
