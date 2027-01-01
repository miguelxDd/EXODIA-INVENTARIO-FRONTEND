import { mountPage, pageOf } from '@shared/testing/page-harness';
import { ConciliacionPageComponent } from './conciliacion-page.component';
import { CuentasTesoreriaPageComponent } from './cuentas-tesoreria-page.component';
import { ExtractoPageComponent } from './extracto-page.component';
import { MovimientosTesoreriaPageComponent } from './movimientos-page.component';
import { TransferenciasPageComponent } from './transferencias-page.component';

const cuenta = {
  id: 13, codigo: 'BCO-1', nombre: 'Banco', tipo: 'BANCO', moneda: 'USD', sobregiro: 0, saldo: 25, activa: true, version: 2,
};
const movimiento = {
  id: 4, numero: 'MOV-000004', cuentaId: 13, sentido: 'SALIDA', tipo: 'EGRESO', importe: 500, fecha: '2026-12-31',
  concepto: 'Alquiler', estado: 'PENDIENTE_APROBACION', registradoPor: 7, version: 1,
};

describe('Tesorería', () => {
  it('edits an account with its version and keeps code and type', async () => {
    const page = await mountPage(CuentasTesoreriaPageComponent, { '/tesoreria/cuentas': [cuenta], '/sucursales': [] });

    expect(page.text()).toContain('BCO-1 · Banco');
    page.component.openAccount(cuenta as never);
    page.component.save({ nombre: 'Banco 2', banco: null, ultimosDigitos: null, sucursalId: null, sobregiro: 0, activa: true });
    const [write] = await page.settle();

    expect(write.request.method).toBe('PUT');
    expect(write.request.body).toEqual(jasmine.objectContaining({ version: 2, nombre: 'Banco 2' }));
  });

  it('does not offer approval to whoever registered the movement', async () => {
    const answers = { '/tesoreria/movimientos': pageOf([movimiento]), '/tesoreria/cuentas': [cuenta] };
    const page = await mountPage(MovimientosTesoreriaPageComponent, answers, { userId: 7 });

    expect(page.text()).toContain('aprueba otra persona');
    expect(page.text()).not.toContain('Rechazar');
  });

  it('lets an exempt administrator approve what they registered', async () => {
    const answers = { '/tesoreria/movimientos': pageOf([movimiento]), '/tesoreria/cuentas': [cuenta] };
    const page = await mountPage(MovimientosTesoreriaPageComponent, answers, { userId: 7, exempt: true });

    expect(page.text()).not.toContain('aprueba otra persona');
    expect(page.text()).toContain('Rechazar');
    expect(page.component.canRevert({ ...movimiento, estado: 'CONFIRMADO' } as never)).toBeTrue();
  });

  it('approves a movement of someone else with its version', async () => {
    const answers = { '/tesoreria/movimientos': pageOf([movimiento]), '/tesoreria/cuentas': [cuenta] };
    const page = await mountPage(MovimientosTesoreriaPageComponent, answers, { userId: 1 });

    page.component.approve(movimiento as never);
    const [write] = await page.settle();

    expect(write.request.url).toContain('/movimientos/4/aprobar');
    expect(write.request.body).toEqual({ version: 1 });
  });

  it('refuses a transfer to the same account', async () => {
    const page = await mountPage(TransferenciasPageComponent, { '/tesoreria/transferencias': pageOf([]), '/tesoreria/cuentas': [cuenta] });

    page.component.open('new');
    page.component.confirm({ cuentaOrigenId: 13, cuentaDestinoId: 13, importe: 1 });

    expect((await page.settle()).length).toBe(0);
    expect(page.component.command.failure()).toBeTruthy();
  });

  it('asks for the file before importing a statement', async () => {
    const page = await mountPage(ConciliacionPageComponent, { '/tesoreria/cuentas': [cuenta], '/tesoreria/extractos': [] });

    page.component.account.setValue(13);
    page.component.form.controls.nombre.setValue('Diciembre');
    page.component.import();

    expect((await page.settle()).length).toBe(0);
    expect(page.component.localError()).toContain('archivo');
  });

  it('proposes an adjustment for an unmatched line', async () => {
    const linea = { id: 9, fila: 2, fecha: '2026-12-31', descripcion: 'Comisión', importe: -1 };
    const page = await mountPage(ExtractoPageComponent, {
      '/extractos/3': { id: 3, cuentaId: 13, nombre: 'Diciembre', lineasOmitidas: 0, importadoEn: '2026-12-31', lineas: [linea] },
      '/extractos/3/diferencias': { noRegistradasEnLibros: [], noReflejadasEnBanco: [] },
    }, { params: { id: '3' } });

    page.component.open('adjust', linea);
    page.component.confirm({ concepto: 'Comisión bancaria' });
    const [write] = await page.settle();

    expect(write.request.url).toContain('/tesoreria/lineas/9/proponer-ajuste');
  });
});
