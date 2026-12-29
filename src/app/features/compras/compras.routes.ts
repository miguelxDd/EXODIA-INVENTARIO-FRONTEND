import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: 'ordenes',
    title: 'Órdenes de compra | Exodia',
    data: { navId: 'purchasing-orders' },
    children: [
      {
        path: '',
        loadComponent: () => import('./ordenes/ordenes-list-page.component').then(m => m.OrdenesListPageComponent),
      },
      {
        path: 'nueva',
        canMatch: [permissionGuard('compras.orden.crear')],
        title: 'Nueva orden de compra | Exodia',
        loadComponent: () => import('./ordenes/orden-form-page.component').then(m => m.OrdenFormPageComponent),
      },
      {
        path: ':id/editar',
        canMatch: [permissionGuard('compras.orden.editar')],
        title: 'Editar orden de compra | Exodia',
        loadComponent: () => import('./ordenes/orden-form-page.component').then(m => m.OrdenFormPageComponent),
      },
      {
        path: ':id',
        title: 'Orden de compra | Exodia',
        loadComponent: () => import('./ordenes/orden-detail-page.component').then(m => m.OrdenDetailPageComponent),
      },
    ],
  },
  { path: '', redirectTo: 'ordenes', pathMatch: 'full' as const },
] satisfies Routes;
