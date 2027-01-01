import type { DocumentoRequest } from './respaldo.model';

export interface AjusteResponse {
  notaAprobacion?: string | null;
  id: number;
  numeroAjuste: string;
  bodegaId: number;
  tipoAjusteCodigo: string;
  tipoAjusteNombre: string;
  motivo?: string;
  estado: string;
  lineas: AjusteLineaResponse[];
  creadoEn: string;
  asignaciones?: AjusteAsignacion[] | null;
  motivoAjusteId?: number | null;
  motivoAjusteNombre?: string | null;
  creadoPor?: number | null;
  version?: number | null;
  solicitadoPor?: number | null;
  resueltoPor?: number | null;
  resueltoEn?: string | null;
  motivoRechazo?: string | null;
}

export interface AjusteLineaResponse {
  id: number;
  contenedorId: number;
  codigoBarras: string;
  cantidadAnterior?: number;
  cantidadNueva?: number;
  cantidadAjuste?: number;
  precioAnterior?: number;
  precioNuevo?: number;
  unidadId?: number | null;
}

/** Containers a sale adjustment took from. */
export interface AjusteAsignacion {
  referenciaLineaId?: number | null;
  contenedorId: number;
  codigoContenedor: string;
  numeroLote?: string | null;
  fechaVencimiento?: string | null;
  cantidad: number;
  unidadId?: number | null;
}

export interface CrearAjusteRequest {
  bodegaId: number;
  tipoAjusteCodigo: string;
  motivo?: string;
  lineas: AjusteLineaRequest[];
  documento?: DocumentoRequest;
  terceroId?: number;
  motivoAjusteId?: number;
}

export interface AjusteLineaRequest {
  contenedorId: number;
  cantidadNueva?: number;
  precioNuevo?: number;
}

export interface MotivoAjuste {
  id: number;
  codigo: string;
  nombre: string;
  descripcion?: string | null;
  activo?: boolean;
}

export interface CrearMotivoAjusteRequest {
  codigo: string;
  nombre: string;
  descripcion?: string;
}

export interface ActualizarMotivoAjusteRequest {
  nombre?: string;
  descripcion?: string;
}
