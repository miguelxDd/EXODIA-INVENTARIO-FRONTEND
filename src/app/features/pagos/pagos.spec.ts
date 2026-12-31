import { mountPage, pageOf } from '@shared/testing/page-harness';
import { CobroRecaudoPageComponent } from './cobro-recaudo-page.component';
import { CobrosRecaudoPageComponent } from './cobros-recaudo-page.component';
import { ContracargosPageComponent } from './contracargos-page.component';
import { CuentasProveedorPageComponent } from './cuentas-proveedor-page.component';
import { LiquidacionesPageComponent } from './liquidaciones-page.component';
import { ReembolsosPageComponent } from './reembolsos-page.component';

const intent = {
  id: 4, numero: 'PI-000004', origen: 'MANUAL', referencia: 'VE-1', medio: 'TARJETA', importe: 10, estado: 'CREADA', capturado: 0,
  reembolsado: 0, contracargado: 0, aplicacionCxc: 'NO_APLICA', intentos: [], operaciones: [],
};

describe('Pagos', () => {
  it('creates a charge as manual when no receivable is chosen', async () => {
    const page = await mountPage(CobrosRecaudoPageComponent, { '/intenciones': pageOf([intent]), '/sucursales': [] });
    expect(page.text()).toContain('PI-000004');

    page.component.create({ medio: 'TARJETA', importe: 10, referencia: 'VE-1', descripcion: 'Venta', documentoCxcId: null });
    const [create] = await page.settle();

    expect(create.request.body.origen).toBe('MANUAL');
    expect(create.request.headers.has('Idempotency-Key')).toBeTrue();
  });

  it('sends the simulator token only when charging', async () => {
    const page = await mountPage(CobroRecaudoPageComponent, { '/intenciones/4': intent }, { params: { id: '4' } });
    page.component.charge();
    page.component.confirm({ token: 'tok_sim_aprobado' });
    const [charge] = await page.settle();

    expect(charge.request.url).toContain('/intenciones/4/procesar');
    expect(charge.request.body).toEqual({ token: 'tok_sim_aprobado' });
    expect(localStorage.getItem('tok_sim_aprobado')).toBeNull();
  });

  it('does not offer the approval of a refund to whoever asked for it', async () => {
    const refund = { id: 1, numero: 'REE-1', intencionId: 4, importe: 2, motivo: 'Devolución', estado: 'PENDIENTE_APROBACION', solicitadoPor: 9 };
    const page = await mountPage(ReembolsosPageComponent, { '/reembolsos': pageOf([refund]) }, { userId: 9 });

    expect(page.text()).toContain('aprueba otra persona');
    expect(page.text()).not.toContain('Rechazar');
  });

  it('names the provider account of a settlement', async () => {
    const page = await mountPage(LiquidacionesPageComponent, {
      '/pagos/cuentas': [{ id: 1, codigo: 'SIM', nombre: 'Simulador', activa: true }],
      '/liquidaciones': pageOf([{ id: 1, numero: 'LIQ-1', cuentaProveedorId: 1, fecha: '2026-12-31', bruto: 10, comision: 0.3, neto: 9.7, operaciones: [] }]),
    });
    expect(page.text()).toContain('SIM · Simulador');
  });

  it('lists disputes and notices under review', async () => {
    const page = await mountPage(ContracargosPageComponent, {
      '/disputas': [{ id: 1, intencionId: 4, externaId: 'D-1', importe: 10, motivo: 'No reconocido', estado: 'ABIERTA' }],
      '/avisos': [{ id: 2, eventoExterno: 'evt-2', tipo: 'captura', claveExterna: 'x', estado: 'REVISION', nota: 'Sin intención' }],
    });
    expect(page.text()).toContain('No reconocido');
    expect(page.text()).toContain('Sin intención');
  });

  it('lists provider accounts', async () => {
    const page = await mountPage(CuentasProveedorPageComponent, {
      '/pagos/cuentas': [{ id: 1, codigo: 'SIM', nombre: 'Simulador', proveedor: 'SIMULADOR', activa: true }],
      '/tesoreria/cuentas': [],
    });
    expect(page.text()).toContain('SIM · Simulador');
  });
});
