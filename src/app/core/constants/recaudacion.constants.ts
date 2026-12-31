import type { EstadoIntencion, EstadoReembolso } from '@core/models';

export const RECAUDACION_UI = {
  CREATE: 'Crear', SAVE: 'Guardar',
  LOAD_ERROR: 'No se pudo cargar la información de Pagos.', BACK: 'Volver', DONE: 'Registrado.', ACTIONS: 'Acciones',
  NUMBER: 'Número', STATE: 'Estado', AMOUNT: 'Importe', DATE: 'Fecha', REASON: 'Motivo', TYPE: 'Tipo', NAME: 'Nombre', CODE: 'Código',
  OWN: 'Lo pediste tú: aprueba otra persona.', APPROVE: 'Aprobar', REJECT: 'Rechazar', CHECK: 'Consultar estado',
  METHODS: { TARJETA: 'Tarjeta', TRANSFERENCIA: 'Transferencia' } as const,
  INTENTS: {
    TITLE: 'Cobros', SUBTITLE: 'Cobros con tarjeta y transferencia contra el proveedor simulado.', NEW: 'Nuevo cobro',
    EMPTY: 'No hay cobros.', ALL_STATES: 'Todos los estados', METHOD: 'Medio', REFERENCE: 'Referencia',
    REFERENCE_HINT: 'Letras, números, punto, guion o guion bajo. Por ejemplo, el número de la venta.',
    CUSTOMER: 'Cliente', DESCRIPTION: 'Concepto', ACCOUNT: 'Cuenta de proveedor', BRANCH: 'Sucursal',
    DOCUMENT: 'Documento por cobrar', CHARGE: 'Cobrar', CANCEL: 'Cancelar cobro', REFUND: 'Pedir reembolso',
    TOKEN: 'Tarjeta de prueba', CAPTURED: 'Cobrado', REFUNDED: 'Reembolsado', DISPUTED: 'Contracargado',
    ATTEMPTS: 'Intentos', OPERATIONS: 'Operaciones', TREASURY: 'Tesorería', NO_ATTEMPTS: 'Sin intentos.',
    NO_OPERATIONS: 'Sin operaciones.', APPLIED: 'Aplicación en CxC',
    STATES: { CREADA: 'Creado', PENDIENTE: 'Pendiente', DESCONOCIDA: 'Sin confirmar', RECHAZADA: 'Rechazado', CANCELADA: 'Cancelado',
      CAPTURADA: 'Cobrado', LIQUIDADA: 'Liquidado' } as Readonly<Record<EstadoIntencion, string>>,
    ATTEMPT_STATES: { EN_PROCESO: 'En proceso', APROBADO: 'Aprobado', RECHAZADO: 'Rechazado', PENDIENTE: 'Pendiente',
      DESCONOCIDO: 'Sin confirmar' } as Readonly<Record<string, string>>,
    OPERATION_TYPES: { CAPTURA: 'Captura', REEMBOLSO: 'Reembolso', CONTRACARGO: 'Contracargo',
      REVERSO_CONTRACARGO: 'Reverso de contracargo' } as Readonly<Record<string, string>>,
    TREASURY_STATES: { PENDIENTE: 'Pendiente de registrar', REGISTRADA: 'Registrada' } as Readonly<Record<string, string>>,
    TOKENS: [
      { value: 'tok_sim_aprobado', label: 'Aprobada' }, { value: 'tok_sim_rechazado', label: 'Rechazada' },
      { value: 'tok_sim_pendiente', label: 'Queda pendiente' }, { value: 'tok_sim_timeout', label: 'Sin respuesta (se registra)' },
      { value: 'tok_sim_timeout_sin_registro', label: 'Sin respuesta (no llega)' },
    ],
  },
  REFUNDS: {
    TITLE: 'Reembolsos', SUBTITLE: 'Los pide una persona y los aprueba otra.', EMPTY: 'No hay reembolsos.',
    STATES: { PENDIENTE_APROBACION: 'Por aprobar', PROCESANDO: 'Procesando', DESCONOCIDO: 'Sin confirmar', CONFIRMADO: 'Confirmado',
      RECHAZADO: 'Rechazado' } as Readonly<Record<EstadoReembolso, string>>,
  },
  SETTLEMENTS: {
    TITLE: 'Liquidaciones', SUBTITLE: 'Lo que el adquirente deposita: bruto, comisión y neto.', NEW: 'Liquidar',
    EMPTY: 'No hay liquidaciones.', GROSS: 'Bruto', FEE: 'Comisión', NET: 'Neto', ACCOUNT: 'Cuenta de proveedor',
  },
  DISPUTES: {
    TITLE: 'Contracargos y avisos', SUBTITLE: 'Contracargos abiertos por el adquirente y avisos que requieren revisión.',
    DISPUTES: 'Contracargos', NOTICES: 'Avisos en revisión', EVIDENCE: 'Evidencia', ADD_EVIDENCE: 'Enviar evidencia',
    EMPTY: 'No hay contracargos.', NO_NOTICES: 'No hay avisos por revisar.', EVENT: 'Evento', NOTE: 'Nota',
    STATES: { ABIERTA: 'Abierto', GANADA: 'Ganado', PERDIDA: 'Perdido' } as const,
  },
  ACCOUNTS: {
    TITLE: 'Cuentas de proveedor', SUBTITLE: 'Con qué cuentas de Tesorería liquida cada adquirente.', NEW: 'Nueva cuenta',
    EDIT: 'Editar cuenta', SAVE: 'Guardar', ACQUIRER: 'Cuenta del adquirente', BANK: 'Cuenta de banco', ACTIVE: 'Activa',
    INACTIVE: 'Inactiva', EMPTY: 'No hay cuentas de proveedor.', PROVIDER: 'Proveedor', PROVIDERS: { SIMULADOR: 'Simulador de pruebas' } as Readonly<Record<string, string>>,
  },
} as const;
