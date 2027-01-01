export type AgrupacionCompras = 'PROVEEDOR' | 'SUCURSAL' | 'CATEGORIA' | 'TIPO_LINEA' | 'MES';

export interface FiltroIndicadores {
  desde?: string;
  hasta?: string;
  sucursalId?: number;
  proveedorId?: number;
}

export interface IndicadorCiclos {
  desde: string;
  hasta: string;
  etapas: { etapa: string; documentos: number; promedioDias: number | null; medianaDias: number | null; maximoDias: number | null }[];
}

export interface IndicadorEntregas {
  desde: string;
  hasta: string;
  proveedores: {
    proveedorId: number; proveedor: string; ordenes: number; medidas: number; aTiempo: number;
    porcentajeATiempo: number | null; porcentajeSurtido: number | null; diasAtrasoPromedio: number | null;
  }[];
}

export interface IndicadorComprasAgrupadas {
  desde: string;
  hasta: string;
  agruparPor: AgrupacionCompras;
  total: number;
  filas: { id: number | null; nombre: string; ordenes: number; importe: number; porcentaje: number }[];
}

export interface IndicadorDiferencias {
  desde: string;
  hasta: string;
  facturas: number;
  conDiferencias: number;
  porcentaje: number | null;
  porEstado: { estado: string; facturas: number; total: number }[];
  porRegla: { regla: string; facturas: number }[];
  esperado: number;
  facturado: number;
  capitalizado: number;
  variacion: number;
  porProveedor: { proveedorId: number; proveedor: string; facturas: number; conDiferencias: number; diferencia: number }[];
}

export interface IndicadorOrdenesAbiertas {
  fecha: string;
  ordenes: number;
  pendiente: number;
  vencidas: number;
  tramos: { tramo: string; ordenes: number; pendiente: number }[];
  detalle: {
    ordenId: number; numero: string; proveedorId: number; proveedor: string; estado: string; fechaEmision: string;
    fechaEsperada: string | null; dias: number; diasVencida: number; pendiente: number;
  }[];
  recibidoSinFactura: number;
  detalleSinFactura: { ordenId: number; numero: string; proveedorId: number; proveedor: string; fechaEmision: string; importe: number }[];
}

export interface IndicadorAhorro {
  desde: string;
  hasta: string;
  cotizaciones: number;
  adjudicado: number;
  ahorroFrenteAlPromedio: number;
  ahorroFrenteAlMayor: number;
  detalle: {
    cotizacionId: number; numero: string; fecha: string; lineas: number; adjudicado: number;
    ahorroFrenteAlPromedio: number; ahorroFrenteAlMayor: number;
  }[];
}
