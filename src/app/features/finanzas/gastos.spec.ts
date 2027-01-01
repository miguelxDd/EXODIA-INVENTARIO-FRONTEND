import { GASTOS_UI } from '@core/constants';
import { mountPage, pageOf } from '@shared/testing/page-harness';
import { AnticipoPageComponent } from './gastos/anticipo-page.component';
import { GastosPageComponent } from './gastos/gastos-page.component';
import { RendicionFormPageComponent } from './gastos/rendicion-form-page.component';
import { RendicionPageComponent } from './gastos/rendicion-page.component';

const anticipo = {
  id: 4, numero: 'ANE-000001', empleadoId: 7, empleadoNombre: 'Ana', importe: 100, aplicado: 0, devuelto: 0, saldo: 100,
  motivo: 'Viaje', estado: 'APROBADO', fecha: '2026-12-30', version: 3,
};
const rendicion = {
  id: 6, numero: 'REN-000001', empleadoId: 7, empleadoNombre: 'Ana', descripcion: 'Viaje', estado: 'ENVIADA', fecha: '2026-12-30',
  neto: 10, iva: 0, rentaRetenida: 0, pagado: 10, aplicado: 0, porReembolsar: 10, version: 1, comprobantes: [],
};

describe('Gastos y viáticos', () => {
  it('lists advances by employee name', async () => {
    const page = await mountPage(GastosPageComponent, { '/gastos/anticipos': pageOf([anticipo]), '/usuarios/nombres': [] });

    expect(page.text()).toContain('ANE-000001');
    expect(page.text()).toContain('Ana');
  });

  it('delivers an approved advance from the chosen account', async () => {
    const page = await mountPage(AnticipoPageComponent, { '/gastos/anticipos/4': anticipo, '/sucursales': [], '/tesoreria/cuentas': [] },
      { params: { id: '4' }, userId: 1 });

    page.component.open('deliver');
    page.component.confirm({ formaPago: 'TRANSFERENCIA', cuentaFinancieraId: 2 });
    const [write] = await page.settle();

    expect(write.request.body).toEqual({ version: 3, formaPago: 'TRANSFERENCIA', cuentaFinancieraId: 2 });
  });

  it('hides approval of your own report', async () => {
    const page = await mountPage(RendicionPageComponent, { '/gastos/rendiciones/6': rendicion, '/sucursales': [] },
      { params: { id: '6' }, userId: 7 });

    expect(page.text()).toContain('debe decidirlo');
    expect(page.text()).not.toContain('Aprobar');
  });

  it('takes VAT only from a tax credit voucher and requires the fields', async () => {
    const page = await mountPage(RendicionFormPageComponent, { '/gastos/anticipos': pageOf([]), '/sucursales': [] });

    page.component.save();
    expect((await page.settle()).length).toBe(0);
    page.component.form.controls.descripcion.setValue('Viaje');
    page.component.vouchers.at(0).patchValue({
      numeroDocumento: 'F-1', proveedorDocumento: '0614', proveedorNombre: 'Hotel', descripcion: 'Noche', neto: 10, iva: 1.3,
    });
    page.component.save();
    const [write] = await page.settle();

    expect(write.request.body.comprobantes[0]).toEqual(jasmine.objectContaining({ tipo: 'DTE_COMPRA', iva: 0, neto: 10 }));
    expect(write.request.headers.get('Idempotency-Key')).toBeTruthy();
  });

  it('shows a server rejection under the field it names', async () => {
    const page = await mountPage(RendicionFormPageComponent, { '/gastos/anticipos': pageOf([]), '/sucursales': [] });
    page.component.form.controls.descripcion.setValue('Viaje');
    page.component.vouchers.at(0).patchValue({
      numeroDocumento: 'F-1', proveedorDocumento: '0614', proveedorNombre: 'Hotel', descripcion: 'Noche', neto: 10,
    });
    page.component.save();
    const [write] = await page.settle();
    write.flush({ codigo: 'COM-001', mensaje: 'Datos no válidos', errores: [{ campo: 'comprobantes[0].neto', mensaje: 'Neto excedido' }] },
      { status: 400, statusText: 'Bad Request' });
    await page.settle();

    expect(page.component.command.of('comprobantes.0.neto')).toBe('Neto excedido');
    expect(page.text()).toContain('Neto excedido');
  });

  it('shows the default date of a voucher', async () => {
    const page = await mountPage(RendicionFormPageComponent, { '/gastos/anticipos': pageOf([]), '/sucursales': [] });
    await page.settle();

    expect(page.fixture.nativeElement.querySelector('#v-fecha-0').value).not.toBe('');
  });

  // The voucher takes a later instant than the limit of the picker, which must not blank it.
  it('shows the default date of a voucher added later', async () => {
    const page = await mountPage(RendicionFormPageComponent, { '/gastos/anticipos': pageOf([]), '/sucursales': [] });
    await new Promise(resolve => setTimeout(resolve, 5));

    const buttons = [...page.fixture.nativeElement.querySelectorAll('button')] as HTMLButtonElement[];
    buttons.find(button => button.textContent?.includes(GASTOS_UI.ADD_VOUCHER))!.click();
    await page.settle();

    expect(page.fixture.nativeElement.querySelector('#v-fecha-1').value).not.toBe('');
  });
});
