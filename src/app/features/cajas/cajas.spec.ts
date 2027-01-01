import { By } from '@angular/platform-browser';
import { DataDialogComponent } from '@shared/components/data-dialog/data-dialog.component';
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

  it('opens a shift with the only register and cash box, without asking for the Treasury accounts', async () => {
    const page = await mountPage(MiTurnoPageComponent, {
      '/turnos/mio': null,
      '/tesoreria/cuentas-disponibles': [{ id: 4, codigo: 'CG-1', nombre: 'Caja fuerte', tipo: 'CAJA_GENERAL' }],
      '/sucursales': [{ id: 1, codigo: 'S1', nombre: 'Centro', puntosVenta: [{ id: 7, codigo: 'C1', nombre: 'Mostrador', activo: true }] }],
    }, { denied: ['tesoreria.cuenta.consultar'] });

    page.component.open('open');
    await page.settle();
    const dialog = page.fixture.debugElement.query(By.directive(DataDialogComponent)).componentInstance as DataDialogComponent;

    expect(dialog.values()['puntoVentaId']).toBe(7);
    expect(dialog.values()['cuentaCajaId']).toBe(4);
    expect(dialog.banner()).toBe('');
  });

  it('lets whoever can take cash out withdraw from somebody else\'s open shift', async () => {
    const page = await mountPage(TurnoPageComponent, { '/turnos/3/movimientos': [], '/turnos/3/arqueos': [], '/turnos/3': shift,
      '/cuentas': [{ id: 4, codigo: 'CG-1', nombre: 'Caja fuerte', tipo: 'CAJA_GENERAL', activa: true }] }, { params: { id: '3' } });
    expect(page.text()).toContain('Retirar efectivo');

    page.component.openCashOut('withdraw');
    await page.settle();
    page.component.cashOut({ cuentaCajaId: 4, importe: 10, concepto: 'Remesa' });
    const [withdrawal] = await page.settle();

    expect(withdrawal.request.url).toContain('/turnos/3/retiros');
    expect(withdrawal.request.headers.has('Idempotency-Key')).toBeTrue();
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
