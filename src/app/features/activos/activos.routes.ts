import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: 'registro',
    title: 'Activos fijos | Exodia',
    data: { navId: 'assets-register' },
    canMatch: [permissionGuard('activos.activo.consultar')],
    loadComponent: () => import('./activos-page.component').then(m => m.ActivosPageComponent),
  },
  {
    path: 'registro/:id',
    title: 'Activo fijo | Exodia',
    data: { navId: 'assets-register' },
    canMatch: [permissionGuard('activos.activo.consultar')],
    loadComponent: () => import('./activo-detail-page.component').then(m => m.ActivoDetailPageComponent),
  },
  {
    path: 'depreciacion',
    title: 'Depreciación | Exodia',
    data: { navId: 'assets-depreciation' },
    canMatch: [permissionGuard('activos.activo.consultar')],
    loadComponent: () => import('./depreciacion-page.component').then(m => m.DepreciacionPageComponent),
  },
  {
    path: 'categorias',
    title: 'Categorías de activos | Exodia',
    data: { navId: 'assets-categories' },
    canMatch: [permissionGuard('activos.activo.consultar')],
    loadComponent: () => import('./categorias-page.component').then(m => m.CategoriasPageComponent),
  },
  { path: '', redirectTo: 'registro', pathMatch: 'full' as const },
] satisfies Routes;
