export interface ConciliacionRegla {
  regla: string;
  invariante: number;
  descripcion: string;
  diferencias: number;
}

export interface ConciliacionDiferencia {
  regla: string;
  invariante: number;
  entidad: string;
  entidadId: number;
  esperado?: string | null;
  encontrado?: string | null;
  detalle?: string | null;
}

export interface ConciliacionResponse {
  ejecutadaEn: string;
  cuadra: boolean;
  totalDiferencias: number;
  reglas: ConciliacionRegla[];
  diferencias: ConciliacionDiferencia[];
}
