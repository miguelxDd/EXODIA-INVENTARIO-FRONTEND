import { PromocionFormValue, toParametros, toPromocionRequest } from './promocion-utils';

const value: PromocionFormValue = {
  nombre: ' 3x2 ', descripcion: ' ', tipo: 'NXM', codigoCupon: ' verano ', vigenteDesde: new Date(2026, 11, 1, 8, 5),
  vigenteHasta: null, diasSemana: [6, 1], bodegaId: null, clienteId: null, tipoDocumento: null, prioridad: null,
  acumulable: false, limiteUsos: null, limiteUsosCliente: null, activa: true, productos: [7, null], porcentaje: 10,
  monto: 2, escalones: [{ desde: 6, porcentaje: 5 }, { desde: null, porcentaje: null }], lleva: 3, paga: 2, precio: 9,
  combo: [{ productoId: 4, cantidad: 1 }, { productoId: null, cantidad: 1 }], minimoVenta: 50, incluyeIva: true,
};

describe('promocion-utils', () => {
  it('sends only the parameters of the chosen type', () => {
    expect(toParametros(value)).toEqual({ productoIds: [7], lleva: 3, paga: 2 });
    expect(toParametros({ ...value, tipo: 'COMBO' }))
      .toEqual({ precio: 9, incluyeIva: true, combo: [{ productoId: 4, cantidad: 1 }] });
    expect(toParametros({ ...value, tipo: 'ESCALONADA', productos: [] }))
      .toEqual({ escalones: [{ desde: 6, porcentaje: 5 }] });
  });

  it('normalizes text, coupon, days and local date', () => {
    const request = toPromocionRequest(value);
    expect(request.nombre).toBe('3x2');
    expect(request.descripcion).toBeNull();
    expect(request.codigoCupon).toBe('VERANO');
    expect(request.vigenteDesde).toBe('2026-12-01T08:05:00');
    expect(request.diasSemana).toEqual([1, 6]);
    expect(request.prioridad).toBe(0);
  });

  it('keeps the categories of the rule, except in a combo', () => {
    expect(toParametros({ ...value, categorias: [7] }).categoriaIds).toEqual([7]);
    expect(toParametros({ ...value, tipo: 'COMBO', categorias: [7] }).categoriaIds).toBeUndefined();
  });
});
