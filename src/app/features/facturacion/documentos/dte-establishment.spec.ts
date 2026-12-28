import { DteResponse, Sucursal } from '@core/models';
import { establishmentOf } from './dte-establishment';

const branches = [
  { id: 1, nombre: 'Casa matriz', esCasaMatriz: true, puntosVenta: [{ id: 11, nombre: 'Caja 01' }] },
  { id: 2, nombre: 'Santa Ana', esCasaMatriz: false, puntosVenta: [{ id: 21, nombre: 'Caja 03' }] },
] as unknown as Sucursal[];

const dte = (extra: Partial<DteResponse>) => extra as DteResponse;

describe('establishmentOf', () => {
  it('should name the branch and register and keep the codes as secondary data', () => {
    const result = establishmentOf(dte({ sucursalId: 2, puntoVentaId: 21, codEstablecimiento: 'S002', codPuntoVenta: 'P003' }), branches);
    expect(result).toEqual({ branch: 'Santa Ana', register: 'Caja 03', codes: 'S002 · P003' });
  });

  it('should treat a document without branch as the main branch', () => {
    const result = establishmentOf(dte({ sucursalId: null, puntoVentaId: null }), branches);
    expect(result).toEqual({ branch: 'Casa matriz', register: null, codes: '' });
  });

  it('should never show ids when the branch or register is unknown', () => {
    const result = establishmentOf(dte({ sucursalId: 9, puntoVentaId: 99 }), branches);
    expect(result.branch).toBe('Sucursal no disponible');
    expect(result.register).toBe('Caja no disponible');
  });
});
