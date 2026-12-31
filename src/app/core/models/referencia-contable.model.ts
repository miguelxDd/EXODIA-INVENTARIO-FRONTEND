export type ClaseCuenta = 'ACTIVO' | 'PASIVO' | 'PATRIMONIO' | 'INGRESO' | 'COSTO' | 'GASTO' | 'ORDEN';

export interface CuentaContable {
  id: number;
  codigo: string;
  nombre: string;
  clase: ClaseCuenta;
  imputable: boolean;
  activa: boolean;
}

export interface LibroContable {
  id: number;
  codigo: string;
  nombre: string;
  principal: boolean;
}

export interface DimensionContable {
  id: number;
  codigo: string;
  nombre: string;
  activo: boolean;
}

export interface MayorContable {
  saldoInicial: number;
  saldoFinal: number;
  movimientos: {
    contenido: { partidaId: number; numero: string; fechaContable: string; concepto: string; debe: number; haber: number; saldo: number }[];
  };
}

export interface Opcion<T> {
  value: T;
  label: string;
}
