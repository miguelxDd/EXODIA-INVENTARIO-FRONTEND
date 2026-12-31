import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: 'destino',
    canMatch: [permissionGuard('costos.destino.consultar')],
    title: 'Costos en destino | Exodia',
    data: { navId: 'gestion-landed-costs' },
    loadComponent: () => import('./destino-page.component').then(m => m.DestinoPageComponent),
  },
  {
    path: 'destino/nuevo',
    canMatch: [permissionGuard('costos.destino.registrar')],
    title: 'Registrar costo en destino | Exodia',
    data: { navId: 'gestion-landed-costs' },
    loadComponent: () => import('./destino-form-page.component').then(m => m.DestinoFormPageComponent),
  },
  {
    path: 'destino/prorrateo',
    canMatch: [permissionGuard('costos.destino.consultar')],
    title: 'Prorrateo del costo en destino | Exodia',
    data: { navId: 'gestion-landed-costs' },
    loadComponent: () => import('./prorrateo-page.component').then(m => m.ProrrateoPageComponent),
  },
  {
    path: 'destino/:id',
    canMatch: [permissionGuard('costos.destino.consultar')],
    title: 'Costo en destino | Exodia',
    data: { navId: 'gestion-landed-costs' },
    loadComponent: () => import('./destino-detail-page.component').then(m => m.DestinoDetailPageComponent),
  },
  {
    path: 'rentabilidad',
    canMatch: [permissionGuard('costos.rentabilidad.consultar')],
    title: 'Rentabilidad | Exodia',
    data: { navId: 'gestion-margins' },
    loadComponent: () => import('./rentabilidad-page.component').then(m => m.RentabilidadPageComponent),
  },
  {
    path: 'desviaciones',
    canMatch: [permissionGuard('costos.rentabilidad.consultar')],
    title: 'Desviaciones de costo | Exodia',
    data: { navId: 'gestion-cost-variances' },
    loadComponent: () => import('./desviaciones-page.component').then(m => m.DesviacionesPageComponent),
  },
  { path: '', redirectTo: 'destino', pathMatch: 'full' as const },
] satisfies Routes;
