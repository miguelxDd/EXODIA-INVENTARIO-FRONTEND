export type EstadoEnvioOrden = 'SIN_ENVIAR' | 'ENVIADA' | 'CONFIRMADA' | 'CON_CAMBIOS';
export type EstadoEntregaCorreo = 'EN_COLA' | 'ENTREGADO' | 'FALLIDO' | 'INCIERTO';

export interface EnvioOrden {
  id: number;
  revision: number;
  mensaje: string | null;
  enviadoPor: number;
  enviadoEn: string;
  destinatarios: { correo: string; estado: EstadoEntregaCorreo; detalle: string | null; entregadoEn: string | null }[];
}

export interface ConfirmacionOrden {
  id: number;
  envioId: number;
  fechaConfirmacion: string;
  fechaPrometida: string | null;
  conCambios: boolean;
  observaciones: string | null;
  registradoPor: number;
  registradoEn: string;
}

export interface EmisionOrden {
  estado: EstadoEnvioOrden;
  reenvioPendiente: boolean;
  revision: number;
  correoSugerido: string | null;
  envios: EnvioOrden[];
  confirmaciones: ConfirmacionOrden[];
}

export interface EstadoEmisionOrden {
  ordenId: number;
  estado: EstadoEnvioOrden;
  reenvioPendiente: boolean;
  fechaPrometida: string | null;
}

export interface ConfirmarOrdenRequest {
  fechaConfirmacion: string;
  fechaPrometida?: string;
  conCambios: boolean;
  observaciones?: string;
}
