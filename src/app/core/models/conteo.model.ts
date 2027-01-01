import type { ScopeType } from './existencias.model';

export interface ConteoFisicoResponse {
  notaAprobacion?: string | null;
  id: number;
  numeroConteo: string;
  bodegaId: number;
  estado: string;
  fechaConteo: string;
  comentarios?: string;
  ajusteGeneradoId?: number;
  lineas: ConteoLineaResponse[];
  creadoEn: string;
  ciego?: boolean;
  alcanceTipo?: ScopeType | null;
  alcanceId?: number | null;
  creadoPor?: number | null;
}

export interface ConteoLineaResponse {
  id: number;
  contenedorId: number;
  // Null while a blind count is in progress.
  cantidadSistema?: number | null;
  // Null until the container is counted.
  cantidadContada?: number | null;
  diferencia?: number | null;
  aplicado?: boolean;
  codigoBarras?: string;
  productoId?: number;
  numeroLote?: string | null;
  ubicacionId?: number | null;
  unidadId?: number | null;
  contadoPor?: number | null;
  contadoPorMi?: boolean;
}

export interface CrearConteoAlcanceRequest {
  tipo: ScopeType;
  id: number;
  ciego: boolean;
  comentarios?: string;
}

export interface CrearConteoFisicoRequest {
  bodegaId: number;
  comentarios?: string;
}

export interface RegistrarConteoLineaRequest {
  contenedorId: number;
  cantidadContada: number;
}
