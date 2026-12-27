import { Routes } from '@angular/router';

export default [
  {
    path: 'ventas',
    title: 'Ventas | Exodia',
    data: { navId: 'sales-orders' },
    children: [
      {
        path: '',
        loadComponent: () => import('./ventas/ventas-list-page.component').then(m => m.VentasListPageComponent),
      },
      {
        path: 'nueva',
        title: 'Nueva venta | Exodia',
        loadComponent: () => import('./ventas/venta-form-page.component').then(m => m.VentaFormPageComponent),
      },
      {
        path: ':id/editar',
        title: 'Editar venta | Exodia',
        loadComponent: () => import('./ventas/venta-form-page.component').then(m => m.VentaFormPageComponent),
      },
      {
        path: ':id',
        title: 'Venta | Exodia',
        loadComponent: () => import('./ventas/venta-detail-page.component').then(m => m.VentaDetailPageComponent),
      },
    ],
  },
  {
    path: 'precios',
    title: 'Lista de precios | Exodia',
    data: { navId: 'sales-prices' },
    loadComponent: () => import('./precios/precios-page.component').then(m => m.PreciosPageComponent),
  },
  {
    path: 'promociones',
    title: 'Promociones | Exodia',
    data: { navId: 'sales-promotions' },
    children: [
      {
        path: '',
        loadComponent: () => import('./promociones/promociones-list-page.component').then(m => m.PromocionesListPageComponent),
      },
      {
        path: 'nueva',
        title: 'Nueva promoción | Exodia',
        loadComponent: () => import('./promociones/promocion-form-page.component').then(m => m.PromocionFormPageComponent),
      },
      {
        path: ':id',
        title: 'Promoción | Exodia',
        loadComponent: () => import('./promociones/promocion-form-page.component').then(m => m.PromocionFormPageComponent),
      },
    ],
  },
  { path: '', redirectTo: 'ventas', pathMatch: 'full' as const },
] satisfies Routes;
