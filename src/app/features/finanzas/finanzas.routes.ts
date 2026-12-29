import { Routes } from '@angular/router';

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
  { path: '', redirectTo: 'cuentas-por-pagar', pathMatch: 'full' as const },
] satisfies Routes;
