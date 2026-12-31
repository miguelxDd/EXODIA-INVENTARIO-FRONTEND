import { mountPage, pageOf } from '@shared/testing/page-harness';
import { CuadrePageComponent } from './cuadre-page.component';
import { CuadresPageComponent } from './cuadres-page.component';

const run = {
  id: 2, numero: 'CUA-000002', tipo: 'ADQUIRENTE', desde: '2026-12-01', hasta: '2026-12-31', estado: 'EN_REVISION', revision: 0,
  totalA: 10, totalB: 9, ejecutadoPor: 2, puedeCerrar: true, diferencias: [{ id: 5, tipo: 'MONTO_DISTINTO', referencia: 'PI-1', importeA: 10, importeB: 9, estado: 'ABIERTA', puedeAprobar: false }],
};

describe('Cuadres', () => {
  it('creates a run with an idempotency key', async () => {
    const page = await mountPage(CuadresPageComponent, { '/tesoreria/cuadres': pageOf([run]) });
    expect(page.text()).toContain('CUA-000002');

    page.component.create({ tipo: 'ADQUIRENTE', desde: '2026-12-01', hasta: '2026-12-31' });
    const [create] = await page.settle();

    expect(create.request.headers.has('Idempotency-Key')).toBeTrue();
  });

  it('proposes an explanation for a difference', async () => {
    const page = await mountPage(CuadrePageComponent, { '/cuadres/2': run }, { params: { id: '2' } });
    expect(page.text()).toContain('Monto distinto');

    page.component.decide('proponer', run.diferencias[0] as never);
    page.component.confirm({ motivo: 'Comisión del día' });
    const [propose] = await page.settle();

    expect(propose.request.url).toContain('/cuadres/diferencias/5/proponer');
    expect(propose.request.body).toEqual({ motivo: 'Comisión del día' });
  });

  it('hides closing and approving from whoever executed and proposed', async () => {
    const own = { ...run, ejecutadoPor: 1, puedeCerrar: false,
      diferencias: [{ ...run.diferencias[0], estado: 'PROPUESTA', propuestoPor: 1, puedeAprobar: false }] };
    const page = await mountPage(CuadrePageComponent, { '/cuadres/2': own }, { params: { id: '2' } });

    expect(page.text()).toContain('lo cierra otra persona');
    expect(page.text()).toContain('aprueba otra persona');
    expect(page.text()).not.toContain('Cerrar cuadre');
    expect(page.text()).not.toContain('Rechazar');
  });
});
