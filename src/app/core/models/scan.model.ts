import type { Gs1Data } from '@core/utils/gs1';

export type InventoryScanType = 'CONTENEDOR' | 'UBICACION' | 'RECEPCION' | 'TRANSFERENCIA' | 'PICKING' | 'CONTEO'
  | 'ZONA' | 'PASILLO' | 'ESTANTE' | 'NIVEL' | 'BODEGA' | 'LOTE' | 'PRODUCTO';

export interface InventoryScanResponse {
  tipo: InventoryScanType;
  id: number;
  codigo: string;
  descripcion: string;
  bodegaId?: number;
  productoId?: number;
  sscc?: string;
  gtin14?: string;
  presentacionId?: number;
  numeroLote?: string;
  fechaVencimiento?: string;
  cantidad?: number;
  serie?: string;
}

export interface ScanDestination {
  readonly commands: readonly (string | number)[];
  readonly queryParams?: Readonly<Record<string, string | number>>;
  readonly label: string;
  readonly data?: Gs1Data;
}

export type ScanSource = 'laser' | 'camera';

export type ScanOutcome =
  | { readonly status: 'resolved'; readonly code: string; readonly destination: ScanDestination }
  | { readonly status: 'not-found'; readonly code: string }
  | { readonly status: 'failed'; readonly code: string; readonly message?: string };

export type ScanScopeVerdict = 'handled' | 'pass';
export type ScanFeedbackSeverity = 'success' | 'info' | 'warn' | 'error';

export interface ScanFeedback {
  readonly severity: ScanFeedbackSeverity;
  readonly text: string;
}
