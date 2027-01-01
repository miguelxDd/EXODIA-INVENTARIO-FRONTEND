export type TipoCuadre = 'ADQUIRENTE' | 'AUXILIARES';
export type EstadoDiferenciaCuadre = 'ABIERTA' | 'PROPUESTA' | 'APROBADA' | 'DIFERIDA' | 'RESUELTA';

export interface DiferenciaCuadre {
  notaAprobacion?: string | null;
  id: number;
  tipo: string;
  referencia: string;
  importeA?: number | null;
  importeB?: number | null;
  estado: EstadoDiferenciaCuadre;
  propuesta?: string | null;
  justificacion?: string | null;
  propuestoPor?: number | null;
  puedeAprobar: boolean;
}

export interface Cuadre {
  notaAprobacion?: string | null;
  id: number;
  numero: string;
  tipo: TipoCuadre;
  desde?: string | null;
  hasta?: string | null;
  estado: 'EN_REVISION' | 'CERRADA';
  revision: number;
  totalA: number;
  totalB: number;
  ejecutadoPor?: number | null;
  puedeCerrar: boolean;
  diferencias: DiferenciaCuadre[];
}
