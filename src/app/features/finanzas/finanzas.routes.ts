import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: 'cuentas-por-pagar',
    title: 'Cuentas por pagar | Exodia',
    data: { navId: 'finance-payables' },
    loadComponent: () => import('./cuentas/cuentas-page.component').then(m => m.CuentasPageComponent),
  },
  {
    path: 'cuentas-por-pagar/:id',
    title: 'Cuenta por pagar | Exodia',
    data: { navId: 'finance-payables' },
    loadComponent: () => import('./cuentas/cuenta-detail-page.component').then(m => m.CuentaDetailPageComponent),
  },
  {
    path: 'pagos',
    title: 'Pagos a proveedores | Exodia',
    data: { navId: 'finance-payments' },
    loadComponent: () => import('./pagos/pagos-page.component').then(m => m.PagosPageComponent),
  },
  {
    path: 'pagos/nuevo',
    title: 'Registrar pago | Exodia',
    data: { navId: 'finance-payments' },
    canMatch: [permissionGuard('finanzas.pago.registrar')],
    loadComponent: () => import('./pagos/pago-form-page.component').then(m => m.PagoFormPageComponent),
  },
  {
    path: 'pagos/:id',
    title: 'Pago | Exodia',
    data: { navId: 'finance-payments' },
    loadComponent: () => import('./pagos/pago-detail-page.component').then(m => m.PagoDetailPageComponent),
  },
  {
    path: 'proveedores/:proveedorId',
    title: 'Estado de cuenta | Exodia',
    data: { navId: 'finance-payables' },
    loadComponent: () => import('./estado-cuenta/estado-cuenta-page.component').then(m => m.EstadoCuentaPageComponent),
  },
  { path: '', redirectTo: 'cuentas-por-pagar', pathMatch: 'full' as const },
] satisfies Routes;
