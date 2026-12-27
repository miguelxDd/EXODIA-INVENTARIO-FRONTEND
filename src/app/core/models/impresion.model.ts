export type PrintFormat = 'CARTA' | 'MEDIA_CARTA' | 'TICKET_80MM' | 'TICKET_58MM';

export interface ImpresionConfig {
  formato: PrintFormat;
  copias: number;
  impresionAutomatica: boolean;
  formatos: PrintFormat[];
}

export interface PlantillaDocumento {
  tipoDte: string | null;
  formato: PrintFormat;
  colorAcento: string | null;
  tipografia: 'HELVETICA' | 'TIMES' | 'COURIER';
  mostrarCodigo: boolean;
  mostrarLoteVencimiento: boolean;
  mostrarObservaciones: boolean;
  mostrarCondicionesPago: boolean;
  mostrarDatosBancarios: boolean;
  mostrarEntregadoRecibido: boolean;
  datosBancarios: string | null;
  leyendaEncabezado: string | null;
  pie: string | null;
  agradecimiento: string | null;
  politicaDevoluciones: string | null;
  version: number | null;
}

export interface PlantillasDocumento {
  general: PlantillaDocumento;
  porTipo: PlantillaDocumento[];
}

export interface AjusteImpresion {
  codEstablecimiento: string | null;
  codPuntoVenta: string | null;
  formato: PrintFormat | null;
  formatoCorreo: PrintFormat | null;
  formatosPorTipo: Record<string, PrintFormat>;
  mensajeEncabezado: string | null;
  mensajePie: string | null;
  mostrarLogo: boolean | null;
  mostrarNombreComercial: boolean | null;
  mostrarDesglose: boolean | null;
  copias: number | null;
  impresionAutomatica: boolean | null;
  version: number | null;
}

export interface PuntoEmision {
  codEstablecimiento: string;
  codPuntoVenta: string | null;
  nombre: string;
}

export interface AjustesImpresion {
  ajustes: AjusteImpresion[];
  puntosEmision: PuntoEmision[];
  limites: { formato: PrintFormat; encabezado: number; pie: number }[];
}
