import { ParametrosPromocion, PromocionRequest, TipoDocumentoVenta, TipoPromocion } from '@core/models';

export interface ProductoCantidad { productoId: number | null; cantidad: number | null }
export interface Escalon { desde: number | null; porcentaje: number | null }

export interface PromocionFormValue {
  nombre: string;
  descripcion: string;
  tipo: TipoPromocion;
  codigoCupon: string;
  vigenteDesde: Date | null;
  vigenteHasta: Date | null;
  diasSemana: number[];
  categorias?: number[];
  bodegaId: number | null;
  clienteId: number | null;
  tipoDocumento: TipoDocumentoVenta | null;
  prioridad: number | null;
  acumulable: boolean;
  limiteUsos: number | null;
  limiteUsosCliente: number | null;
  activa: boolean;
  productos: (number | null)[];
  porcentaje: number | null;
  monto: number | null;
  escalones: Escalon[];
  lleva: number | null;
  paga: number | null;
  precio: number | null;
  combo: ProductoCantidad[];
  minimoVenta: number | null;
  incluyeIva: boolean;
}

const two = (n: number): string => String(n).padStart(2, '0');

export const toLocalDateTime = (d: Date): string =>
  `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}:00`;

// Only the parameters of the chosen type are sent.
export const toParametros = (v: PromocionFormValue): ParametrosPromocion => {
  const productoIds = v.productos.filter((id): id is number => id !== null);
  const scoped: ParametrosPromocion = {
    ...(productoIds.length ? { productoIds } : {}),
    ...(v.tipo !== 'COMBO' && v.categorias?.length ? { categoriaIds: v.categorias } : {}),
  };
  switch (v.tipo) {
    case 'PORCENTAJE': return { ...scoped, porcentaje: v.porcentaje };
    case 'MONTO': return { ...scoped, monto: v.monto, incluyeIva: v.incluyeIva };
    case 'ESCALONADA': return {
      ...scoped,
      escalones: v.escalones.filter(e => e.desde !== null && e.porcentaje !== null)
        .map(e => ({ desde: e.desde!, porcentaje: e.porcentaje! })),
    };
    case 'NXM': return { ...scoped, lleva: v.lleva, paga: v.paga };
    case 'COMBO': return {
      precio: v.precio,
      incluyeIva: v.incluyeIva,
      combo: v.combo.filter(c => c.productoId !== null && c.cantidad !== null)
        .map(c => ({ productoId: c.productoId!, cantidad: c.cantidad! })),
    };
    case 'TOTAL_VENTA': return {
      ...scoped, porcentaje: v.porcentaje, monto: v.monto, minimoVenta: v.minimoVenta, incluyeIva: v.incluyeIva,
    };
  }
};

export const toPromocionRequest = (v: PromocionFormValue): PromocionRequest => ({
  nombre: v.nombre.trim(),
  descripcion: v.descripcion.trim() || null,
  tipo: v.tipo,
  codigoCupon: v.codigoCupon.trim().toUpperCase() || null,
  vigenteDesde: v.vigenteDesde ? toLocalDateTime(v.vigenteDesde) : '',
  vigenteHasta: v.vigenteHasta ? toLocalDateTime(v.vigenteHasta) : null,
  diasSemana: [...v.diasSemana].sort((a, b) => a - b),
  bodegaId: v.bodegaId,
  clienteId: v.clienteId,
  tipoDocumento: v.tipoDocumento,
  prioridad: v.prioridad ?? 0,
  acumulable: v.acumulable,
  limiteUsos: v.limiteUsos,
  limiteUsosCliente: v.limiteUsosCliente,
  activa: v.activa,
  parametros: toParametros(v),
});
