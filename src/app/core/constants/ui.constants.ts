export const HTTP_ERROR_MESSAGES = {
  NETWORK: 'No se pudo conectar con el servidor. Verifica tu conexión a internet.',
  UNAUTHORIZED: 'Tu sesión ha expirado. Por favor inicia sesión nuevamente.',
  FORBIDDEN: 'No tienes permisos para realizar esta acción.',
  PERMISSION: (action: string, company?: string) =>
    `Te falta el permiso «${action}». Pídeselo a un administrador de ${company || 'la empresa'}.`,
  NOT_ALLOWED: (company?: string) =>
    `Tu cuenta no tiene permiso para esta operación. Pídeselo a un administrador de ${company || 'la empresa'}.`,
  CONTEXT_CHANGED: 'Cambiaste de empresa o sucursal en otra pestaña. Recarga la página.',
  NOT_FOUND: 'El recurso solicitado no fue encontrado.',
  OUT_OF_SCOPE: 'No disponible con tu alcance.',
  COMPANY_CONTEXT_REQUIRED: 'Debes definir una empresa activa para usar el sistema.',
  COMPANY_CONTEXT_NOT_FOUND: (empresaId: string) =>
    `La empresa activa (${empresaId}) no existe en este backend de inventario. Solicita al administrador que revise tu cuenta.`,
  UNPROCESSABLE_ENTITY: 'Los datos enviados no son válidos. Revisa el formulario e intenta de nuevo.',
  SERVER_ERROR: 'Ocurrió un error en el servidor. Intenta de nuevo más tarde.',
  CONFLICT: 'La operación entra en conflicto con otra ya registrada. Actualiza los datos antes de repetirla.',
  SERVICE_UNAVAILABLE: 'Un servicio necesario no está disponible. Intenta de nuevo en unos minutos.',
  UNEXPECTED: (status: number) => `Error inesperado (${status}). Intenta de nuevo.`,
} as const;

export const SUPPORT_UI = {
  TITLE: 'No se pudo completar la solicitud',
  CODE: (code: string) => `Código de seguimiento: ${code}`,
  COPY: 'Copiar código',
  COPY_LABEL: 'Copiar el código de seguimiento completo',
  COPIED: 'Código copiado',
  COPY_FAILED: 'No se pudo copiar. Selecciona el código completo:',
} as const;

export const UI_MESSAGES = {
  EMPTY_VALUE: '-',
  BODEGA_CODE_HELP: 'Corto y único, sin espacios. No se puede cambiar después.',
  BODEGA_COUNTRY_HELP: 'Escríbelo o elige una sugerencia.',
  SELECT_BODEGA: 'Selecciona una bodega para ver sus ubicaciones.',
  LOAD_BODEGAS: 'No se pudieron cargar las bodegas. Intenta de nuevo.',
  CREATE_BODEGA: 'No se pudo crear la bodega. Revisa los datos e intenta de nuevo.',
  CREATE_BODEGA_SUCCESS: 'La bodega fue creada correctamente.',
  LOAD_UBICACIONES: 'No se pudieron cargar las ubicaciones. Intenta de nuevo.',
  LOAD_STOCK: 'No se pudo cargar el stock. Intenta de nuevo.',
  LOAD_KARDEX: 'No se pudo cargar el kardex. Intenta de nuevo.',
  LOAD_RECEPCIONES: 'No se pudieron cargar las recepciones. Intenta de nuevo.',
  LOAD_TRANSFERENCIAS: 'No se pudieron cargar las transferencias. Intenta de nuevo.',
  CONFIRM_TRANSFERENCIA_SUCCESS: 'La transferencia fue confirmada correctamente.',
  CONFIRM_TRANSFERENCIA_ERROR: 'No se pudo confirmar la transferencia. Intenta de nuevo.',
  DISPATCH_TRANSFERENCIA_SUCCESS: 'La transferencia fue despachada correctamente.',
  DISPATCH_TRANSFERENCIA_ERROR: 'No se pudo despachar la transferencia. Intenta de nuevo.',
  LOAD_AJUSTES: 'No se pudieron cargar los ajustes. Intenta de nuevo.',
  LOAD_PICKING: 'No se pudieron cargar las órdenes de picking. Intenta de nuevo.',
  EXECUTE_PICKING_SUCCESS: 'La orden de picking fue ejecutada correctamente.',
  EXECUTE_PICKING_ERROR: 'No se pudo ejecutar la orden de picking. Intenta de nuevo.',
  LOAD_CONTEOS: 'No se pudieron cargar los conteos físicos. Intenta de nuevo.',
  APPLY_CONTEO_SUCCESS: 'El conteo físico fue aplicado correctamente.',
  APPLY_CONTEO_ERROR: 'No se pudo aplicar el conteo físico. Intenta de nuevo.',
  UPDATE_BODEGA: 'No se pudo actualizar la bodega. Revisa los datos e intenta de nuevo.',
  UPDATE_BODEGA_SUCCESS: 'La bodega fue actualizada correctamente.',
  DEACTIVATE_BODEGA: 'No se pudo desactivar la bodega. Intenta de nuevo.',
  DEACTIVATE_BODEGA_SUCCESS: 'La bodega fue desactivada correctamente.',
  DEACTIVATE_BODEGA_CONFIRM: '¿Estás seguro de que deseas desactivar esta bodega? Esta acción no se puede deshacer.',
  CREATE_UBICACION: 'No se pudo crear la ubicación. Revisa los datos e intenta de nuevo.',
  CREATE_UBICACION_SUCCESS: 'La ubicación fue creada correctamente.',
  UPDATE_UBICACION: 'No se pudo actualizar la ubicación. Revisa los datos e intenta de nuevo.',
  UPDATE_UBICACION_SUCCESS: 'La ubicación fue actualizada correctamente.',
  LOAD_LOTES: 'No se pudieron cargar los lotes. Intenta de nuevo.',
  UPDATE_LOTE_SUCCESS: 'El lote fue actualizado correctamente.',
  UPDATE_LOTE: 'No se pudo actualizar el lote. Intenta de nuevo.',
  REQUIRED_FIELD: 'Este campo es obligatorio.',
} as const;

export const AUTH_MESSAGES = {
  RATE_LIMITED: (minutes: number) =>
    `Demasiados intentos desde esta red. Espera ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'} e inténtalo de nuevo.`,
  BUSY: 'Vuelve a intentarlo en unos segundos.',
  RETRY_IN: (countdown: string) => `Podrás volver a intentarlo en ${countdown}.`,
  SERVICE_DOWN: 'El servicio no está disponible en este momento. Tu sesión no se ha cerrado; inténtalo en unos segundos.',
  INVALID: 'Usuario o contraseña incorrectos. Revisa tus datos e intenta de nuevo.',
  DENIED: 'Tu cuenta no tiene módulos asignados en esta empresa. Solicita los permisos al administrador.',
  UNAVAILABLE: 'No se pudo verificar tu acceso. Vuelve a intentarlo en unos minutos.',
  EXPIRED: 'Tu sesión venció o se cerró. Inicia sesión de nuevo.',
  LOGOUT_OFFLINE: 'Saliste de este dispositivo. No pudimos confirmar el cierre en el servidor.',
  MODULE_DENIED: 'Tu cuenta no tiene permiso para esa sección. Pide acceso al módulo a un administrador de la empresa.',
  PASSWORD_CHANGED: 'Contraseña actualizada. Cerramos tus sesiones abiertas: inicia sesión con la nueva contraseña.',
} as const;

export const SIGN_IN_UI = {
  FORGOT: '¿Olvidaste tu contraseña?',
  MFA_WRONG: 'El código no es correcto. Espera el siguiente en tu app o usa un código de recuperación.',
  MFA_EXPIRED: 'La verificación venció o se agotaron los intentos. Inicia sesión de nuevo.',
  MFA_UNAVAILABLE: 'La verificación en dos pasos no está disponible. Inténtalo de nuevo en unos minutos.',
} as const;
