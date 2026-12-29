import type { Aviso, TipoReferencia } from '@core/models';
import { avisoDestino } from './aviso-destino';

const aviso = (extra: Partial<Aviso> = {}): Aviso =>
  ({ id: 1, tipoEvento: 'x', titulo: '', texto: '', enlace: null, referencia: null, creadoEn: '', leido: false, ...extra });
const ref = (tipo: TipoReferencia, id: string | null = '7') => aviso({ referencia: { tipo, codigo: 'COD', id } });

describe('avisoDestino', () => {
  const all = () => true;
  const none = () => false;

  it('should open the record of each reference type', () => {
    expect(avisoDestino(ref('DTE', 'AB-12'), all)).toEqual({ commands: ['/facturacion', 'documentos'], queryParams: { codigo: 'AB-12' } });
    expect(avisoDestino(ref('ORDEN_COMPRA'), all)).toEqual(jasmine.objectContaining({ commands: ['/compras', 'ordenes', '7'] }));
    expect(avisoDestino(ref('VENTA'), all)).toEqual(jasmine.objectContaining({ commands: ['/ventas', 'ventas', '7'] }));
    expect(avisoDestino(ref('RECEPCION'), all)).toEqual({ commands: ['/operaciones', 'recepciones'], queryParams: { id: '7' } });
    expect(avisoDestino(ref('AJUSTE'), all)).toEqual({ commands: ['/operaciones', 'ajustes'], queryParams: { id: '7' } });
    expect(avisoDestino(ref('PRODUCTO'), all)).toEqual({ commands: ['/inventario', 'stock'], queryParams: { productoId: '7' } });
    expect(avisoDestino(ref('PRODUCTO'), m => m === 'catalogo.producto.editar'))
      .toEqual({ commands: ['/catalogo', 'productos'], queryParams: { texto: 'COD' } });
    expect(avisoDestino(ref('LOTE'), all)).toEqual(jasmine.objectContaining({ commands: ['/inventario', 'lotes', '7'] }));
    expect(avisoDestino(ref('REPORTE'), all)).toEqual(jasmine.objectContaining({ commands: ['/reportes', 'trabajos'] }));
    expect(avisoDestino(ref('IMPORTACION'), all)).toEqual(jasmine.objectContaining({ commands: ['/importacion', '7'] }));
  });

  it('should not link a reference without id, without permission or with a strange id', () => {
    expect(avisoDestino(ref('VENTA', null), all)).toBeNull();
    expect(avisoDestino(ref('VENTA'), none)).toBeNull();
    expect(avisoDestino(ref('VENTA', '../7'), all)).toBeNull();
  });

  it('should open the list of an older notice without reference', () => {
    expect(avisoDestino(aviso({ tipoEvento: 'compras.orden.aprobada', titulo: 'Orden OC-000012' }), all))
      .toEqual({ commands: ['/compras', 'ordenes'] });
  });

  it('should fall back to a web link only', () => {
    expect(avisoDestino(aviso({ enlace: 'https://example.com/consulta' }), none))
      .toEqual({ external: 'https://example.com/consulta' });
    expect(avisoDestino(aviso({ enlace: 'javascript:alert(1)' }), all)).toBeNull();
  });

  it('should open the minimum rules of a product below its minimum', () => {
    const notice = { ...ref('PRODUCTO'), tipoEvento: 'inventario.stock.bajo-minimo' };

    expect(avisoDestino(notice, all)).toEqual({ commands: ['/inventario', 'maximos-minimos'], queryParams: { productoId: '7' } });
    expect(avisoDestino(notice, none)).toBeNull();
  });
});
