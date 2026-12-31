import type { CalculoVenta, LineaCalculoRequest, TipoDocumentoVenta } from './ventas.model';

export type TipoPromocion = 'PORCENTAJE' | 'MONTO' | 'ESCALONADA' | 'NXM' | 'COMBO' | 'TOTAL_VENTA';
export type SituacionPromocion = 'VIGENTE' | 'PROGRAMADA' | 'VENCIDA' | 'AGOTADA' | 'INACTIVA';

export interface ParametrosPromocion {
  productoIds?: number[];
  categoriaIds?: number[];
  porcentaje?: number | null;
  monto?: number | null;
  escalones?: { desde: number; porcentaje: number }[];
  lleva?: number | null;
  paga?: number | null;
  precio?: number | null;
  combo?: { productoId: number; cantidad: number }[];
  minimoVenta?: number | null;
  incluyeIva?: boolean | null;
}

export interface PromocionRequest {
  nombre: string;
  descripcion: string | null;
  tipo: TipoPromocion;
  codigoCupon: string | null;
  vigenteDesde: string;
  vigenteHasta: string | null;
  diasSemana: number[];
  bodegaId: number | null;
  clienteId: number | null;
  tipoDocumento: TipoDocumentoVenta | null;
  prioridad: number;
  acumulable: boolean;
  limiteUsos: number | null;
  limiteUsosCliente: number | null;
  activa: boolean;
  parametros: ParametrosPromocion;
}

export interface Promocion extends PromocionRequest {
  id: number;
  situacion: SituacionPromocion;
  usos: number;
  version: number;
}

export interface SimulacionPromocionRequest {
  promocion: PromocionRequest;
  tipoDocumento: TipoDocumentoVenta;
  lineas: LineaCalculoRequest[];
}

export type SimulacionPromocion = CalculoVenta;

export type NumeracionVentas = 'EMPRESA' | 'SUCURSAL';

export interface ConfiguracionVentas {
  numeracion: NumeracionVentas;
  descuentoMaximo: number | null;
  puedeAutorizar: boolean;
  diasReserva: number;
  diasVigenciaCotizacion?: number;
  permitirBackorder?: boolean;
  exigirCobro?: boolean;
  margenMinimo?: number | null;
}

export interface ConfiguracionVentasRequest {
  descuentoMaximo: number | null;
  diasReserva: number;
  numeracion: NumeracionVentas;
  diasVigenciaCotizacion?: number;
  permitirBackorder: boolean;
  exigirCobro: boolean;
  margenMinimo: number;
}

export interface PromocionesFiltros {
  activa?: boolean | null;
  tipo?: TipoPromocion | null;
  q?: string;
  pagina?: number;
  tamano?: number;
}
