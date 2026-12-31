import { mountPage, pageOf } from '@shared/testing/page-harness';
import { CajaChicaPageComponent } from './caja-chica-page.component';
import { FondoPageComponent } from './fondo-page.component';
import { DENOMINATIONS, MiTurnoPageComponent } from './mi-turno-page.component';
import { TurnoPageComponent } from './turno-page.component';
import { TurnosPageComponent } from './turnos-page.component';

const shift = {
  id: 3, numero: 'TUR-000003', puntoVentaId: 1, puntoVentaCodigo: 'CAJ-1', puntoVentaNombre: 'Mostrador', sucursalId: 1,
  cajeroId: 9, estado: 'ABIERTO', fondoInicial: 25, abiertoEn: '2026-12-31T08:00:00-06:00', version: 2,
};

describe('Cajas', () => {
  it('counts blind: sends only the denominations with quantity and shows nothing expected', async () => {
    const page = await mountPage(MiTurnoPageComponent, { '/turnos/mio': shift });
    expect(page.text()).toContain('TUR-000003');
    expect(page.text()).not.toContain('Esperado');

    page.component.open('count');
    page.component.confirm({ [`d${DENOMINATIONS.indexOf(20)}`]: 1, [`d${DENOMINATIONS.indexOf(5)}`]: 1 });
    const [count] = await page.settle();

    expect(count.request.url).toContain('/turnos/3/arqueo');
    expect(count.request.body).toEqual({ version: 2, denominaciones: [{ valor: 20, cantidad: 1 }, { valor: 5, cantidad: 1 }] });
  });

  it('lists shifts', async () => {
    const page = await mountPage(TurnosPageComponent, { '/cajas/turnos': pageOf([shift]) });
    expect(page.text()).toContain('CAJ-1 · Mostrador');
  });

  it('does not offer to approve the difference to the cashier who counted', async () => {
    const pending = { ...shift, estado: 'EN_APROBACION', contado: 20, esperado: 25, diferencia: -5 };
    const page = await mountPage(TurnoPageComponent, { '/turnos/3/movimientos': [], '/turnos/3/arqueos': [], '/turnos/3': pending },
      { params: { id: '3' }, userId: 9 });

    expect(page.text()).toContain('Es tuyo');
    expect(page.text()).not.toContain('Rechazar');
  });

  it('creates a petty cash fund with an idempotency key', async () => {
    const page = await mountPage(CajaChicaPageComponent, { '/cajas/fondos': [], '/sucursales': [] });
    page.component.open(null);
    page.component.save({ codigo: 'CC-1', nombre: 'Oficina', montoFijo: 100, limiteVale: 25 });
    const [create] = await page.settle();

    expect(create.request.headers.has('Idempotency-Key')).toBeTrue();
  });

  it('hides the approval of a voucher from whoever registered it', async () => {
    const voucher = { id: 1, numero: 'VAL-1', importe: 5, concepto: 'Agua', beneficiario: 'Ana', estado: 'PENDIENTE', registradoPor: 9, version: 0 };
    const page = await mountPage(FondoPageComponent, {
      '/fondos/2/vales': [voucher], '/fondos/2/reposiciones': [{ id: 1, numero: 'RP-1', cuentaId: 1, importe: 10, estado: 'APROBADA', registradaPor: 1, version: 1 }],
      '/cajas/fondos/2': { id: 2, codigo: 'CC-1', nombre: 'Oficina', montoFijo: 100, limiteVale: 25, saldo: 95, activo: true, version: 0 },
    }, { params: { id: '2' }, userId: 9 });

    expect(page.text()).toContain('CC-1 · Oficina');
    expect(page.text()).toContain('Es tuyo');
    expect(page.text()).toContain('Aprobada');
  });
});
