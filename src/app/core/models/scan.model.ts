export type InventoryScanType = 'CONTENEDOR' | 'UBICACION' | 'RECEPCION' | 'TRANSFERENCIA' | 'PICKING' | 'CONTEO'
  | 'ZONA' | 'PASILLO' | 'ESTANTE' | 'NIVEL' | 'BODEGA' | 'LOTE';

export interface InventoryScanResponse {
  tipo: InventoryScanType;
  id: number;
  codigo: string;
  descripcion: string;
  bodegaId?: number;
  productoId?: number;
}

export interface ScanDestination {
  readonly commands: readonly (string | number)[];
  readonly queryParams?: Readonly<Record<string, string | number>>;
  readonly label: string;
}

export type ScanSource = 'laser' | 'camera';

export type ScanOutcome =
  | { readonly status: 'resolved'; readonly code: string; readonly destination: ScanDestination }
  | { readonly status: 'not-found'; readonly code: string }
  | { readonly status: 'failed'; readonly code: string };

export type ScanScopeVerdict = 'handled' | 'pass';
export type ScanFeedbackSeverity = 'success' | 'info' | 'warn' | 'error';

export interface ScanFeedback {
  readonly severity: ScanFeedbackSeverity;
  readonly text: string;
}
