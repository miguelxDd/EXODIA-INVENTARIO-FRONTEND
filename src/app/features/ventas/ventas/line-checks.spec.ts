import { PreparacionLinea } from '@core/models';
import { lineIssues } from './line-checks';

const data: PreparacionLinea = {
  productoId: 1, sku: 'A', nombre: 'Producto', activo: true, unidadId: 3, unidadNombre: 'Kilogramo',
  manejaLote: false, manejaVencimiento: false, tratamientoIva: 'GRAVADO', precioSugerido: 2, origenPrecio: 'LISTA',
  existencias: 5,
};

describe('lineIssues', () => {
  const blocks = (value: PreparacionLinea, quantity: number) => lineIssues(value, quantity).some(i => i.blocksConfirm);

  it('accepts an active product with enough stock', () => expect(blocks(data, 5)).toBeFalse());
  it('blocks a quantity above the available stock', () => expect(blocks(data, 6)).toBeTrue());
  it('blocks a product without stock', () => expect(blocks({ ...data, existencias: 0 }, 1)).toBeTrue());
  it('blocks an inactive product', () => expect(blocks({ ...data, activo: false }, 1)).toBeTrue());
  it('does not block when the stock is unknown', () => expect(blocks({ ...data, existencias: null }, 100)).toBeFalse());

  it('only informs that the product handles lots', () => {
    const issues = lineIssues({ ...data, manejaLote: true }, 1);
    expect(issues.length).toBe(1);
    expect(issues[0].blocksConfirm).toBeFalse();
  });
});
