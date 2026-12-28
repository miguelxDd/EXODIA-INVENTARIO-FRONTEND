export interface DocumentoRequest {
  tipo: string;
  numero: string;
  fecha: string;
}

export interface RespaldoRequest {
  documento?: DocumentoRequest;
  terceroId?: number;
}

export type ReferenciaRespaldo = 'RECEPCION' | 'PICKING' | 'AJUSTE' | 'CONTEO_FISICO' | 'MERMA';

export interface AdjuntarDocumentoRequest extends RespaldoRequest {
  tipoReferencia: ReferenciaRespaldo;
  referenciaId: number;
  documento: DocumentoRequest;
}
