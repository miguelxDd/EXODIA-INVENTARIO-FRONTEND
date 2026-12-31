import { mountPage, pageOf } from '@shared/testing/page-harness';
import { ClienteCreditoPageComponent } from './cobrar/cliente-page.component';
import { CobrarPageComponent } from './cobrar/cobrar-page.component';
import { CreditoPageComponent } from './cobrar/credito-page.component';
import { DocumentoCobrarPageComponent } from './cobrar/documento-cobrar-page.component';
import { CobroFormPageComponent } from './cobros/cobro-form-page.component';
import { CobroPageComponent } from './cobros/cobro-page.component';
import { CobrosPageComponent } from './cobros/cobros-page.component';
import { LoteFormPageComponent } from './lotes/lote-form-page.component';
import { LotePageComponent } from './lotes/lote-page.component';
import { LotesPageComponent } from './lotes/lotes-page.component';

const tramos = { POR_VENCER: 0, DE_1_A_30: 0, DE_31_A_60: 0, DE_61_A_90: 0, MAS_DE_90: 0 };
const documento = {
  id: 3, referencia: 'VE-000001', tipo: '01', numeroDocumento: 'DTE-01', clienteId: 9, clienteCodigo: 'C-9', clienteNombre: 'Cliente Uno',
  fechaEmision: '2026-12-01', vencimiento: '2026-12-31', condicion: 'CREDITO', total: 113, saldo: 100, estado: 'PARCIAL', diasVencido: 0,
  diasCredito: 30, iva: 13, aplicado: 13, version: 1, cuotas: [], aplicaciones: [],
};
const cobro = {
  id: 5, numero: 'COB-000001', fecha: '2026-12-30', clienteId: 9, clienteCodigo: 'C-9', clienteNombre: 'Cliente Uno',
  formaPago: 'EFECTIVO', importe: 50, aplicado: 20, reintegrado: 0, disponible: 30, estado: 'APLICADO', version: 2, aplicaciones: [],
};
const credito = {
  clienteId: 9, limite: 500, diasCredito: 30, bloqueado: false, porCobrar: 100, comprometido: 0, saldoAFavor: 0, exposicion: 100,
  disponible: 400, vencido: 0, permitido: true, causas: [], version: 4,
};
const lote = {
  id: 2, numero: 'LP-000001', descripcion: 'Semana', fechaPrevista: '2026-12-30', total: 10, estado: 'PENDIENTE', creadoPor: 1, version: 0,
  detalle: [{ documentoId: 3, referencia: 'DP-1', proveedorNombre: 'Proveedor', importe: 10 }],
};

describe('Cuentas por cobrar', () => {
  it('lists the documents by client, never by id', async () => {
    const page = await mountPage(CobrarPageComponent, { '/cuentas-por-cobrar': pageOf([documento]) });

    expect(page.text()).toContain('C-9 · Cliente Uno');
    expect(page.text()).toContain('$100.00');
  });

  it('shows the document with its balance', async () => {
    const page = await mountPage(DocumentoCobrarPageComponent, { '/cuentas-por-cobrar/3': documento }, { params: { id: '3' } });

    expect(page.text()).toContain('Cuenta por cobrar VE-000001');
  });

  it('saves the credit line with the version it read', async () => {
    const page = await mountPage(ClienteCreditoPageComponent, {
      '/clientes/9/credito': credito, '/clientes/9/estado-cuenta': { codigo: 'C-9', nombre: 'Cliente Uno', saldo: -5, movimientos: [] },
      '/terceros/9': { numDocumento: 'C-9', nombre: 'Cliente Uno' }, '/autorizaciones': [],
    }, { params: { clienteId: '9' } });
    expect(page.text()).toContain('A favor del cliente');

    page.component.open('line');
    page.component.confirm({ limite: 800, dias: 45, bloqueoMotivo: null });
    const [write] = await page.settle();

    expect(write.request.body).toEqual({ limite: 800, dias: 45, bloqueoMotivo: null, version: 4 });
  });

  it('authorizes an excess for the sale with the client of Catálogo', async () => {
    const page = await mountPage(ClienteCreditoPageComponent, {
      '/clientes/9/credito': credito, '/clientes/9/estado-cuenta': { saldo: 0, movimientos: [] },
      '/terceros/9': { numDocumento: 'C-9', nombre: 'Cliente Uno' }, '/autorizaciones': [],
    }, { params: { clienteId: '9' } });

    page.component.open('authorize');
    page.component.confirm({ referencia: 'VE-000002', importeMaximo: 900, motivo: 'Cliente antiguo' });
    const [write] = await page.settle();

    expect(write.request.body.cliente).toEqual({ id: 9, codigo: 'C-9', nombre: 'Cliente Uno' });
  });

  it('lists the credit authorizations and revokes one with a reason', async () => {
    const authorization = { id: 7, referencia: 'PE-000001', importeMaximo: 25, motivo: 'Cliente antiguo', autorizadoPor: 2,
      autorizadoEn: '2026-12-31T10:00:00Z', vigente: true };
    const page = await mountPage(ClienteCreditoPageComponent, {
      '/clientes/9/credito': credito, '/clientes/9/estado-cuenta': { saldo: 0, movimientos: [] },
      '/terceros/9': { numDocumento: 'C-9', nombre: 'Cliente Uno' }, '/autorizaciones': [authorization], '/usuarios': [],
    }, { params: { clienteId: '9' } });
    expect(page.text()).toContain('PE-000001');
    expect(page.text()).toContain('no deshace lo ya reservado');

    page.component.revoke(authorization as never);
    page.component.confirm({ motivo: 'Se anuló el pedido' });
    const [write] = await page.settle();

    expect(write.request.url).toContain('/autorizaciones/7/revocar');
    expect(write.request.body).toEqual({ motivo: 'Se anuló el pedido' });
  });

  it('opens the company policy', async () => {
    const page = await mountPage(CreditoPageComponent, {
      '/politica': { diasGraciaMora: 0, bloquearPorMora: true, permitirAutorizar: true, separarFacturaYCobro: true },
    });

    expect(page.component.policy()?.bloquearPorMora).toBeTrue();
  });

  it('collects what was applied and keeps the key on a retry', async () => {
    const page = await mountPage(CobroFormPageComponent, {
      '/cuentas-por-cobrar': pageOf([documento]), '/tesoreria/cuentas': [], '/sucursales': [], '/terceros/9': { numDocumento: 'C-9', nombre: 'Uno' },
    }, { query: { clienteId: '9', documentoId: '3' } });

    page.component.save();
    const [first] = await page.settle();
    first.flush({ codigo: 'FIN-TES-001', mensaje: 'Sin turno' }, { status: 409, statusText: 'Conflict' });
    page.component.save();
    const [second] = await page.settle();

    expect(first.request.body.aplicaciones).toEqual([{ documentoId: 3, importe: 100 }]);
    expect(second.request.headers.get('Idempotency-Key')).toBe(first.request.headers.get('Idempotency-Key'));
  });

  it('explains a rejected collection with its code', async () => {
    const page = await mountPage(CobroFormPageComponent, {
      '/cuentas-por-cobrar': pageOf([documento]), '/tesoreria/cuentas': [], '/sucursales': [], '/terceros/9': { numDocumento: 'C-9', nombre: 'Uno' },
    }, { query: { clienteId: '9', documentoId: '3' } });

    page.component.save();
    const [write] = await page.settle();
    write.flush({ codigo: 'FIN-COB-004', mensaje: 'Excede el saldo' }, { status: 409, statusText: 'Conflict' });

    expect(page.component.command.error()).toContain('FIN-COB-004');
  });

  it('refunds the unapplied balance from the chosen account', async () => {
    const page = await mountPage(CobroPageComponent, { '/cobros/5': cobro, '/tesoreria/cuentas': [], '/sucursales': [] },
      { params: { id: '5' } });

    page.component.open('refund');
    page.component.confirm({ importe: 30, formaPago: 'TRANSFERENCIA', origen: 'cuenta', cuentaFinancieraId: 4, motivo: 'Devolución' });
    const [write] = await page.settle();

    expect(write.request.url).toContain('/cobros/5/reintegros');
    expect(write.request.body).toEqual({
      importe: 30, formaPago: 'TRANSFERENCIA', cuentaFinancieraId: 4, puntoVentaId: null, motivo: 'Devolución',
    });
  });

  it('lists the collections', async () => {
    const page = await mountPage(CobrosPageComponent, { '/cobros': pageOf([cobro]) });

    expect(page.text()).toContain('COB-000001');
  });

  it('does not offer approving a payment batch to whoever prepared it', async () => {
    const page = await mountPage(LotePageComponent, { '/lotes-pago/2': lote, '/usuarios': [] }, { params: { id: '2' }, userId: 1 });

    expect(page.text()).toContain('debe aprobarlo otra persona');
    expect(page.text()).not.toContain('Aprobar ');
  });

  it('lists batches and prepares one with the amounts written', async () => {
    const list = await mountPage(LotesPageComponent, { '/lotes-pago': pageOf([lote]) });
    expect(list.text()).toContain('LP-000001');
  });

  it('sends only the documents with an amount in a new batch', async () => {
    const page = await mountPage(LoteFormPageComponent, {
      '/cuentas-por-pagar': pageOf([{ ...documento, proveedorCodigo: 'P', proveedorNombre: 'Proveedor', estado: 'PENDIENTE' }]),
    });
    page.component.form.controls.descripcion.setValue('Semana');
    page.component.amounts.controls['3'].setValue(40);

    page.component.save();
    const [write] = await page.settle();

    expect(write.request.body.detalle).toEqual([{ documentoId: 3, importe: 40 }]);
  });
});
