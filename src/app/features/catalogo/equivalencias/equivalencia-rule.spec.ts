import { toleranceStatus } from '../productos/producto-inventario.component';
import { CATALOGO_UI } from '@core/constants';
import { ConfigMerma } from '@core/models';
import { ruleSentence } from './equivalencia-rule';

const box = { nombre: 'Caja', abreviatura: 'cj', codigo: 'CJ' };
const each = { nombre: 'Unidad', abreviatura: 'und', codigo: 'UND' };
const limit = (productoId: number | null, bodegaId: number | null) =>
  ({ id: 1, productoId, bodegaId, tipoMerma: 'MANUAL' }) as ConfigMerma;

describe('Unit equivalences rules', () => {
  it('should read a rule in the direction of its operation', () => {
    expect(ruleSentence(box, each, 12, 'MULTIPLICAR')).toBe('1 Caja = 12 und');
    expect(ruleSentence(each, box, 12, 'DIVIDIR')).toBe('12 und = 1 Caja');
  });

  it('should tell when a merma limit replaces the product tolerance', () => {
    const ui = CATALOGO_UI.PRODUCT_INVENTORY;
    expect(toleranceStatus([], 7)).toBe(ui.APPLIES);
    expect(toleranceStatus([limit(8, null)], 7)).toBe(ui.APPLIES);
    expect(toleranceStatus([limit(null, null)], 7)).toBe(ui.REPLACED_GENERAL);
    expect(toleranceStatus([limit(null, null), limit(7, null)], 7)).toBe(ui.REPLACED_OWN);
    expect(toleranceStatus([limit(7, 2)], 7)).toBe(ui.PARTIAL);
  });
});
