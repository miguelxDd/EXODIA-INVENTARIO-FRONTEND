import { Routes } from '@angular/router';

export default [
  {
    path: 'productos',
    title: 'Productos | Exodia',
    data: { navId: 'catalog-products' },
    loadComponent: () => import('./productos/productos-page.component').then(m => m.ProductosPageComponent),
  },
  {
    path: 'productos/:id/cambiar-unidad',
    title: 'Cambiar unidad base | Exodia',
    data: { navId: 'catalog-products' },
    loadComponent: () => import('./productos/cambio-unidad/cambio-unidad-page.component').then(m => m.CambioUnidadPageComponent),
  },
  {
    path: 'terceros',
    title: 'Clientes y proveedores | Exodia',
    data: { navId: 'catalog-parties' },
    loadComponent: () => import('./terceros/terceros-page.component').then(m => m.TercerosPageComponent),
  },
  {
    path: 'unidades',
    title: 'Unidades de medida | Exodia',
    data: { navId: 'catalog-units' },
    loadComponent: () => import('./unidades/unidades-page.component').then(m => m.UnidadesPageComponent),
  },
  {
    path: 'equivalencias',
    title: 'Equivalencias entre unidades | Exodia',
    data: { navId: 'catalog-equivalences' },
    loadComponent: () => import('./equivalencias/equivalencias-page.component').then(m => m.EquivalenciasPageComponent),
  },
  { path: '', redirectTo: 'productos', pathMatch: 'full' as const },
] satisfies Routes;
