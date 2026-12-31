import { Routes } from '@angular/router';
import { CATALOGO_PANTALLAS } from '@core/constants/navigation.constants';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: 'productos',
    title: 'Productos | Exodia',
    data: { navId: 'catalog-products' },
    canMatch: [permissionGuard(...CATALOGO_PANTALLAS.productos)],
    loadComponent: () => import('./productos/productos-page.component').then(m => m.ProductosPageComponent),
  },
  {
    path: 'productos/:id/cambiar-unidad',
    title: 'Cambiar unidad base | Exodia',
    data: { navId: 'catalog-products' },
    canMatch: [permissionGuard(...CATALOGO_PANTALLAS.productos)],
    loadComponent: () => import('./productos/cambio-unidad/cambio-unidad-page.component').then(m => m.CambioUnidadPageComponent),
  },
  {
    path: 'categorias',
    title: 'Categorías | Exodia',
    data: { navId: 'catalog-categories' },
    canMatch: [permissionGuard(...CATALOGO_PANTALLAS.categorias)],
    loadComponent: () => import('./categorias/categorias-page.component').then(m => m.CategoriasPageComponent),
  },
  {
    path: 'terceros',
    title: 'Clientes y proveedores | Exodia',
    data: { navId: 'catalog-parties' },
    canMatch: [permissionGuard(...CATALOGO_PANTALLAS.terceros)],
    loadComponent: () => import('./terceros/terceros-page.component').then(m => m.TercerosPageComponent),
  },
  {
    path: 'unidades',
    title: 'Unidades de medida | Exodia',
    data: { navId: 'catalog-units' },
    canMatch: [permissionGuard(...CATALOGO_PANTALLAS.unidades)],
    loadComponent: () => import('./unidades/unidades-page.component').then(m => m.UnidadesPageComponent),
  },
  {
    path: 'equivalencias',
    title: 'Equivalencias entre unidades | Exodia',
    data: { navId: 'catalog-equivalences' },
    canMatch: [permissionGuard(...CATALOGO_PANTALLAS.unidades)],
    loadComponent: () => import('./equivalencias/equivalencias-page.component').then(m => m.EquivalenciasPageComponent),
  },
  { path: '', redirectTo: 'productos', pathMatch: 'full' as const },
] satisfies Routes;
