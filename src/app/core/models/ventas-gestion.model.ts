export interface MargenLinea {
  lineaId: number;
  productoId: number | null;
  descripcion: string;
  cantidad: number;
  neto: number;
  costo: number | null;
  margen: number | null;
  porcentaje: number | null;
}

export interface MargenVenta {
  notaAprobacion?: string | null;
  neto: number;
  costo: number | null;
  margen: number | null;
  porcentaje: number | null;
  estimado: boolean;
  minimo: number | null;
  requiereAprobacion: boolean;
  aprobadoPor: number | null;
  lineas: MargenLinea[];
}

export type TipoAprobacionVenta = 'MARGEN_VENTA' | 'MARGEN_PEDIDO' | 'DEVOLUCION' | 'COMISION';

export interface AprobacionVenta {
  tipo: TipoAprobacionVenta;
  id: number;
  ventaId: number | null;
  numero: string;
  clienteNombre: string | null;
  importe: number | null;
  detalle: string | null;
  solicitadoPor: number | null;
  solicitadoPorNombre: string | null;
  solicitadoEn: string | null;
}

export type BaseComision = 'VENTA_NETA' | 'MARGEN' | 'COBRADO';

export interface VendedorVenta {
  usuarioId: number;
  nombre: string;
}

export interface TramoComision {
  desde: number;
  porcentaje: number;
}

export interface ReglaComisionRequest {
  nombre: string;
  base: BaseComision;
  grupo: string;
  prioridad: number;
  vendedorId: number | null;
  listaPrecioId: number | null;
  productoId: number | null;
  categoriaId: number | null;
  desde: string;
  hasta: string | null;
  activa: boolean;
  tramos: TramoComision[];
}

export interface ReglaComision extends ReglaComisionRequest {
  id: number;
  vendedorNombre: string | null;
  categoriaNombre: string | null;
  version: number;
}

export type EstadoComision = 'CALCULADA' | 'APROBADA' | 'PAGADA';

export interface LiquidacionComision {
  notaAprobacion?: string | null;
  id: number;
  periodo: string;
  estado: EstadoComision;
  total: number;
  ventasSinCosto: number;
  calculadaPor: number | null;
  calculadaEn: string | null;
  aprobadaPor: number | null;
  aprobadaEn: string | null;
  pagadaPor: number | null;
  pagadaEn: string | null;
  version: number;
  vendedores: { vendedorId: number; vendedorNombre: string | null; comision: number }[];
  lineas: {
    vendedorId: number;
    reglaId: number;
    reglaNombre: string;
    base: BaseComision;
    ventaId: number;
    ventaNumero: string;
    importeBase: number;
    porcentaje: number;
    comision: number;
  }[];
}

export interface DiferenciaVenta {
  tipo: string;
  gravedad: 'AVISO' | 'INCIDENCIA';
  detalle: string;
  ventaId: number;
  numero: string;
  clienteId: number;
  clienteNombre: string | null;
  fecha: string;
  total: number;
  estado: string;
  error: string | null;
}

export interface ConciliacionVentas {
  resumen: { tipo: string; gravedad: 'AVISO' | 'INCIDENCIA'; cantidad: number; importe: number }[];
  diferencias: DiferenciaVenta[];
}

export interface DiferenciaCaja {
  tipo: 'SIN_MOVIMIENTO' | 'SIN_COBRO' | 'IMPORTE_DISTINTO';
  referencia: string;
  ventaId: number | null;
  numero: string | null;
  turnoNumero: string | null;
  importeVentas: number | null;
  importeCaja: number | null;
}

export interface ConciliacionCajaVentas {
  desde: string;
  hasta: string;
  comparados: number;
  diferencias: DiferenciaCaja[];
}

export interface CategoriaOpcion {
  id: number;
  nombre: string;
  ruta: string | null;
}
