import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: 'contratos',
    title: 'Préstamos | Exodia',
    data: { navId: 'loans-contracts' },
    canMatch: [permissionGuard('financiamiento.contrato.consultar')],
    loadComponent: () => import('./contratos-page.component').then(m => m.ContratosPageComponent),
  },
  {
    path: 'contratos/:id',
    title: 'Préstamo | Exodia',
    data: { navId: 'loans-contracts' },
    canMatch: [permissionGuard('financiamiento.contrato.consultar')],
    loadComponent: () => import('./contrato-detail-page.component').then(m => m.ContratoDetailPageComponent),
  },
  {
    path: 'deuda',
    title: 'Devengo y porción corriente | Exodia',
    data: { navId: 'loans-debt' },
    canMatch: [permissionGuard('financiamiento.contrato.consultar')],
    loadComponent: () => import('./deuda-page.component').then(m => m.DeudaPageComponent),
  },
  { path: '', redirectTo: 'contratos', pathMatch: 'full' as const },
] satisfies Routes;
