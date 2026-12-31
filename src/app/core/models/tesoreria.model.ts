export type TipoCuentaFinanciera = 'BANCO' | 'CAJA_GENERAL' | 'ADQUIRENTE';

export interface CuentaFinanciera {
  id: number;
  codigo: string;
  nombre: string;
  tipo: TipoCuentaFinanciera;
  banco?: string | null;
  ultimosDigitos?: string | null;
  moneda: string;
  sucursalId?: number | null;
  sobregiro: number;
  saldo: number;
  activa: boolean;
  version: number;
}
