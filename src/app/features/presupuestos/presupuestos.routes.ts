import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

const consultar = permissionGuard('presupuestos.presupuesto.consultar');

export default [
  {
    path: '',
    canMatch: [consultar],
    title: 'Presupuestos | Exodia',
    data: { navId: 'gestion-budgets' },
    loadComponent: () => import('./presupuestos-page.component').then(m => m.PresupuestosPageComponent),
  },
  {
    path: 'control',
    canMatch: [consultar],
    title: 'Control presupuestario | Exodia',
    data: { navId: 'gestion-budget-policy' },
    loadComponent: () => import('./politica-page.component').then(m => m.PoliticaPageComponent),
  },
  {
    path: 'disponible',
    canMatch: [consultar],
    title: 'Disponible y compromisos | Exodia',
    data: { navId: 'gestion-budget-available' },
    loadComponent: () => import('./disponible-page.component').then(m => m.DisponiblePageComponent),
  },
  {
    path: 'versiones/:id',
    canMatch: [consultar],
    title: 'Versión de presupuesto | Exodia',
    data: { navId: 'gestion-budgets' },
    loadComponent: () => import('./version-page.component').then(m => m.VersionPageComponent),
  },
  {
    path: 'versiones/:id/ejecucion',
    canMatch: [consultar],
    title: 'Ejecución del presupuesto | Exodia',
    data: { navId: 'gestion-budgets' },
    loadComponent: () => import('./ejecucion-page.component').then(m => m.EjecucionPageComponent),
  },
  {
    path: ':id',
    canMatch: [consultar],
    title: 'Presupuesto | Exodia',
    data: { navId: 'gestion-budgets' },
    loadComponent: () => import('./presupuesto-detail-page.component').then(m => m.PresupuestoDetailPageComponent),
  },
] satisfies Routes;
