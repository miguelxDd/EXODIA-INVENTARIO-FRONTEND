export type TipoSincronizacion = 'RECEPCION_INVENTARIO' | 'DEVOLUCION_INVENTARIO' | 'AJUSTE_COSTO'
  | 'CUENTA_POR_PAGAR' | 'NOTA_CREDITO' | 'ACTIVOS' | 'PRESUPUESTO' | 'LIQUIDACION_CARGO' | 'EMISION_DTE' | 'NOTA_PROVEEDOR' | 'AJUSTE_NOTA' | 'LIBERACION_INSPECCION';
export type DestinoSincronizacion = 'INVENTARIO' | 'FINANZAS' | 'ACTIVOS' | 'PRESUPUESTOS' | 'COSTOS' | 'FACTURACION';

export interface SincronizacionPendiente {
  tipo: TipoSincronizacion;
  destino: DestinoSincronizacion;
  id: number;
  ordenId: number | null;
  ordenNumero: string | null;
  facturaId: number | null;
  documento: string;
  estado: 'PENDIENTE' | 'FALLIDA';
  intentos: number;
  ultimoError: string | null;
  desde: string;
  proximoIntento: string | null;
}

export interface ReintentoSincronizacion {
  resuelto: boolean;
  pendiente: SincronizacionPendiente | null;
}
