import type { Aviso } from '@core/models';
import { avisoDestino } from './aviso-destino';

const aviso = (tipoEvento: string, extra: Partial<Aviso> = {}): Aviso =>
  ({ id: 1, tipoEvento, titulo: '', texto: '', enlace: null, creadoEn: '', leido: false, ...extra });

describe('avisoDestino', () => {
  const all = () => true;
  const none = () => false;

  it('should open the order by its number', () => {
    const target = avisoDestino(aviso('compras.orden.aprobada', { titulo: 'Orden OC-000012 aprobada' }), all);

    expect(target).toEqual({ commands: ['/compras', 'ordenes'], queryParams: { numero: 'OC-000012' } });
  });

  it('should stay without destination when the module is not allowed', () => {
    expect(avisoDestino(aviso('compras.orden.aprobada'), none)).toBeNull();
  });

  it('should fall back to a web link only', () => {
    const link = aviso('facturacion.dte.emitido', { enlace: 'https://example.com/consulta' });

    expect(avisoDestino(link, none)).toEqual({ external: 'https://example.com/consulta' });
    expect(avisoDestino(aviso('otro', { enlace: 'javascript:alert(1)' }), all)).toBeNull();
  });
});
