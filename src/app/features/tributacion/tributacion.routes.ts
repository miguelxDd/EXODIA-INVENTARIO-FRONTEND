import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: 'libros',
    title: 'Libros de IVA | Exodia',
    data: { navId: 'tax-books' },
    canMatch: [permissionGuard('tributacion.libro.consultar')],
    loadComponent: () => import('./libros-iva-page.component').then(m => m.LibrosIvaPageComponent),
  },
  {
    path: 'liquidaciones',
    title: 'Liquidación de IVA | Exodia',
    data: { navId: 'tax-settlements' },
    canMatch: [permissionGuard('tributacion.liquidacion.consultar')],
    loadComponent: () => import('./liquidaciones-page.component').then(m => m.LiquidacionesPageComponent),
  },
  {
    path: 'liquidaciones/:id',
    title: 'Liquidación de IVA | Exodia',
    data: { navId: 'tax-settlements' },
    canMatch: [permissionGuard('tributacion.liquidacion.consultar')],
    loadComponent: () => import('./liquidacion-detail-page.component').then(m => m.LiquidacionDetailPageComponent),
  },
  {
    path: 'politicas',
    title: 'Políticas fiscales | Exodia',
    data: { navId: 'tax-policies' },
    canMatch: [permissionGuard('tributacion.politica.consultar')],
    loadComponent: () => import('./politicas-page.component').then(m => m.PoliticasPageComponent),
  },
  { path: '', redirectTo: 'libros', pathMatch: 'full' as const },
] satisfies Routes;
