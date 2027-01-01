export type EstadoExpediente = 'ABIERTO' | 'CERRADO' | 'ANULADO';
export type Incoterm = 'EXW' | 'FCA' | 'FAS' | 'FOB' | 'CFR' | 'CIF' | 'CPT' | 'CIP' | 'DAP' | 'DPU' | 'DDP';
export type ModalidadTransporte = 'MARITIMA' | 'AEREA' | 'TERRESTRE' | 'MULTIMODAL';
export type EstadoEmbarque =
  'PROGRAMADO' | 'DESPACHADO' | 'EN_TRANSITO' | 'ARRIBADO' | 'EN_ADUANA' | 'LIBERADO' | 'ENTREGADO' | 'CANCELADO';
export type TipoDocumentoImportacion = 'DUCA' | 'BL' | 'GUIA_AEREA' | 'CARTA_PORTE' | 'POLIZA' | 'FACTURA_COMERCIAL'
  | 'PACKING_LIST' | 'CERTIFICADO_ORIGEN' | 'OTRO';
export type TipoGastoImportacion = 'FLETE' | 'SEGURO' | 'ARANCEL' | 'DAI' | 'AGENTE_ADUANAL' | 'ALMACENAJE' | 'OTRO';
export type ClaseDocumentoGasto = 'CCF' | 'FACTURA' | 'DUCA' | 'OTRO';
export type BaseDistribucion = 'VALOR' | 'CANTIDAD' | 'PESO';
export type EstadoGastoImportacion = 'REGISTRADO' | 'APROBADO' | 'ANULADO';

export interface ExpedienteResumen {
  id: number;
  numero: string;
  proveedorId: number;
  proveedorNombre: string;
  incoterm: Incoterm;
  estado: EstadoExpediente;
  ordenes: string[];
  embarques: number;
  embarquesEnTransito: number;
}

export interface LineaOrdenExpediente {
  id: number;
  productoId: number;
  descripcion: string | null;
  unidadNombre: string | null;
  cantidadBase: number;
  embarcadaBase: number;
  recibidaBase: number;
}

export interface OrdenExpediente {
  id: number;
  numero: string;
  estado: string;
  fechaEmision: string;
  total: number;
  lineas: LineaOrdenExpediente[];
}

export interface Embarque {
  id: number;
  numero: number;
  estado: EstadoEmbarque;
  transportista: string | null;
  documentoTransporte: string | null;
  contenedor: string | null;
  salidaEstimada: string | null;
  arriboEstimado: string | null;
  fechaControl: string | null;
  propiedad: 'VENDEDOR' | 'COMPRADOR';
  enTransitoBajoControl: boolean;
  version: number;
  lineas: { ordenId: number; lineaOrdenId: number; cantidadBase: number }[];
  eventos: { estado: EstadoEmbarque; fecha: string; nota: string | null; registradoPor: number; registradoEn: string }[];
}

export interface DocumentoExpediente {
  id: number;
  embarqueId: number | null;
  tipo: TipoDocumentoImportacion;
  numero: string | null;
  fecha: string | null;
  nombre: string;
}

export interface GastoImportacion {
  id: number;
  numero: string;
  tipo: TipoGastoImportacion;
  proveedorId: number;
  proveedorNombre: string;
  numeroDocumento: string;
  fecha: string;
  importe: number;
  iva: number;
  total: number;
  capitalizable: boolean;
  base: BaseDistribucion;
  estado: EstadoGastoImportacion;
  constancia: string | null;
  motivoAnulacion: string | null;
  puedeAprobar: boolean;
  cuentaPorPagar: { estado: string; error: string | null } | null;
  envios: { ordenId: number; referencia: string; importe: number; estado: string; error: string | null }[];
  version: number;
  claseDocumento: ClaseDocumentoGasto;
  baseIva: number | null;
}

export interface CostosExpediente {
  valorMercancia: number;
  cargosEstimados: number;
  cargosFacturados: number;
  estimadoCubierto: number;
  cargosPorFacturar: number;
  gastosExpediente: number;
  gastosSinAprobar: number;
  gastosNoCapitalizables: number;
  costoEnDestino: number;
  variacionCostoVenta: number;
  cargos: { ordenId: number; cargoId: number; tipo: string; estimado: number; cubierto: number; facturado: number }[];
}

export interface Expediente {
  id: number;
  numero: string;
  proveedorId: number;
  proveedorNombre: string;
  incoterm: Incoterm;
  incotermLugar: string | null;
  paisOrigen: string | null;
  modalidad: ModalidadTransporte | null;
  agenteAduanal: string | null;
  observaciones: string | null;
  estado: EstadoExpediente;
  motivoEstado: string | null;
  version: number;
  ordenes: OrdenExpediente[];
  embarques: Embarque[];
  documentos: DocumentoExpediente[];
  gastos: GastoImportacion[];
  costos: CostosExpediente;
}

export interface ExpedienteRequest {
  version?: number;
  proveedorId: number;
  incoterm: Incoterm;
  ordenIds: number[];
  incotermLugar?: string;
  paisOrigen?: string;
  modalidad?: ModalidadTransporte;
  agenteAduanal?: string;
  observaciones?: string;
}

export interface EmbarqueRequest {
  version?: number;
  transportista?: string;
  documentoTransporte?: string;
  contenedor?: string;
  salidaEstimada?: string;
  arriboEstimado?: string;
  lineas: { ordenId: number; lineaOrdenId: number; cantidadBase: number }[];
}

export interface EstadoEmbarqueRequest {
  version: number;
  estado: EstadoEmbarque;
  fecha: string;
  nota?: string;
}

export interface DocumentoExpedienteRequest {
  tipo: TipoDocumentoImportacion;
  nombre: string;
  tipoContenido: string;
  contenido: string;
  embarqueId?: number;
  numero?: string;
  fecha?: string;
}

export interface GastoImportacionRequest {
  tipo: TipoGastoImportacion;
  proveedorId: number;
  numeroDocumento: string;
  fecha: string;
  importe: number;
  iva?: number;
  ivaAcreditable?: boolean;
  capitalizable?: boolean;
  base?: BaseDistribucion;
  embarqueId?: number;
  diasCredito?: number;
  descripcion?: string;
  claseDocumento?: ClaseDocumentoGasto;
  baseIva?: number;
}
