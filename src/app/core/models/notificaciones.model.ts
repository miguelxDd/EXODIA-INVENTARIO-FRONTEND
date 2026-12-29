export interface PaginaNotificaciones<T> {
  contenido: T[];
  pagina: number;
  tamano: number;
  total: number;
}

export type TipoReferencia =
  | 'DTE' | 'ORDEN_COMPRA' | 'VENTA' | 'RECEPCION' | 'AJUSTE' | 'PRODUCTO' | 'LOTE' | 'REPORTE' | 'IMPORTACION' | 'FACTURA_COMPRA' | 'DEVOLUCION_PROVEEDOR' | 'SOLICITUD_COMPRA'
  | 'CUENTA_POR_PAGAR';

export interface ReferenciaAviso {
  tipo: TipoReferencia;
  codigo: string;
  /** Identifier in the owning service; for a DTE, its generation code. */
  id: string | null;
}

export interface Aviso {
  id: number;
  tipoEvento: string;
  titulo: string;
  texto: string;
  enlace: string | null;
  referencia: ReferenciaAviso | null;
  creadoEn: string;
  leido: boolean;
}

export type CanalAviso = 'correo' | 'bandeja';

export interface Preferencia {
  tipoEvento: string;
  nombre: string;
  canal: CanalAviso;
  habilitado: boolean;
}

export type PreferenciaCambio = Omit<Preferencia, 'nombre'>;

export interface VariableEvento {
  nombre: string;
  descripcion: string;
  ejemplo: string;
  obligatoria: boolean;
  secreta: boolean;
}

export interface TextoPlantilla {
  asunto: string;
  cuerpo: string;
}

export interface ReglaDestinatarios {
  alReceptor: boolean;
  correoAUsuarios: boolean;
  canales: CanalAviso[];
  modulos: string[];
  correos: string[];
  reenviarInciertos: boolean;
  /** Reaches whoever holds any of these Accesos actions through their roles. */
  acciones: string[];
}

export interface TipoEvento {
  codigo: string;
  nombre: string;
  /** Carries a secret: only mail to its recipient, with a fixed audience. */
  sensible: boolean;
  /** Only mail to its recipient (a secret or an account notice). */
  privado: boolean;
  variables: VariableEvento[];
  reglaBase: ReglaDestinatarios;
  textosBase: Partial<Record<CanalAviso, TextoPlantilla>>;
}

export interface Plantilla extends TextoPlantilla {
  id: number;
  tipoEvento: string;
  canal: CanalAviso;
  idioma: string;
  version: number;
}

export type PlantillaNueva = Omit<Plantilla, 'id' | 'version'>;

export interface VistaPreviaPlantilla {
  asunto: string;
  texto: string;
  html: string;
}

export interface Regla extends ReglaDestinatarios {
  tipoEvento: string;
  sensible: boolean;
  privado: boolean;
  personalizada: boolean;
  version: number | null;
}

export type SeguridadSmtp = 'NINGUNA' | 'STARTTLS' | 'TLS';

export interface SmtpRemitente {
  host: string;
  puerto: number;
  seguridad: SeguridadSmtp;
  correoRemitente: string;
  usuario: string | null;
  tieneClave: boolean;
}

export interface Remitente {
  nombre: string;
  correoRespuesta: string | null;
  idioma: string;
  smtp: SmtpRemitente | null;
  marcaSincronizadaEn: string | null;
  version: number | null;
}

export interface RemitenteCambio {
  nombre: string;
  correoRespuesta: string | null;
  idioma: string;
  smtp: (Omit<SmtpRemitente, 'tieneClave'> & { clave: string | null }) | null;
}

export type EstadoEnvio =
  | 'PENDIENTE' | 'ENVIANDO' | 'ENVIADO' | 'FALLIDO' | 'REBOTADO' | 'SIN_DESTINATARIOS' | 'INCIERTO' | 'CERRADO' | 'CANCELADO';

export interface Envio {
  id: number;
  tipoEvento: string;
  canal: string;
  destinatario: string | null;
  asunto: string;
  estado: EstadoEnvio;
  intentos: number;
  proximoIntentoEn: string | null;
  enviadoEn: string | null;
  ultimoError: string | null;
  conAdjuntos: boolean;
  documento: string | null;
  reenviable: boolean;
  sensible: boolean;
  creadoEn: string;
  version: number;
}

export interface EnvioFiltros {
  estado?: EstadoEnvio;
  tipoEvento?: string;
  destinatario?: string;
  desde?: string;
  hasta?: string;
  pagina: number;
  tamano: number;
}

export interface EventoFallido {
  eventoId: string | null;
  tipoEvento: string | null;
  motivo: string | null;
  fallidoEn: string | null;
  intentos: number;
  reprocesos: number;
  campos: string[];
}

export type ReprocesoEventos = { todos: true; limite: number } | { eventoIds: string[]; limite: number };
