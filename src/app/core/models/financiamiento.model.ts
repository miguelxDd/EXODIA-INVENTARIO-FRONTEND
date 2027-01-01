export type EstadoContrato = 'BORRADOR' | 'APROBADO' | 'ACTIVO' | 'PAGADO' | 'ANULADO';

export interface ContratoPrestamo {
  notaAprobacion?: string | null;
  creadoPor: number;
  id: number;
  numero: string;
  sucursalId: number | null;
  prestamistaNombre: string;
  referenciaContrato: string | null;
  capital: number;
  tasaAnual: number;
  metodo: 'FRANCES' | 'ALEMAN';
  plazoMeses: number;
  fechaFirma: string;
  fechaPrimeraCuota: string;
  estado: EstadoContrato;
  saldoCapital: number;
  cronogramaVersion: number;
  fechaDesembolso: string | null;
  motivoAnulacion: string | null;
  version: number;
}

export interface CuotaPrestamo {
  numero: number;
  vence: string;
  saldoInicial: number;
  capital: number;
  interes: number;
  saldoFinal: number;
  estado: 'PENDIENTE' | 'PAGADA' | 'SUSTITUIDA';
  pagadaEl: string | null;
}

export interface PagoPrestamo {
  id: number;
  numero: string;
  tipo: 'CUOTA' | 'ANTICIPADO';
  cuotaNumero: number | null;
  modalidad: 'REDUCIR_CUOTA' | 'REDUCIR_PLAZO' | null;
  fecha: string;
  capital: number;
  interes: number;
  total: number;
  referenciaBancaria: string | null;
}

export interface DevengoInteres {
  id: number;
  periodo: string;
  fecha: string;
  importe: number;
}

export interface GarantiaPrestamo {
  id: number;
  tipo: 'HIPOTECA' | 'PRENDA' | 'FIANZA' | 'DEPOSITO' | 'OTRA';
  descripcion: string;
  valor: number | null;
  vigenteHasta: string | null;
}

export interface CorridaDevengo {
  periodo: string;
  devengados: number;
  importe: number;
  yaDevengados: number;
  omitidos: { contratoId: number; numero: string; motivo: string }[];
}

export interface PorcionDeuda {
  fecha: string;
  corriente: number;
  noCorriente: number;
  contratos: { contratoId: number; numero: string; saldo: number; corriente: number; noCorriente: number }[];
}
