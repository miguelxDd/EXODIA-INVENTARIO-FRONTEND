import { Routes } from '@angular/router';

export default [
  {
    path: 'catalogo',
    title: 'Catálogo de reportes | Exodia',
    data: { navId: 'reports-catalog' },
    loadComponent: () => import('./reportes-catalogo-page.component').then(m => m.ReportesCatalogoPageComponent),
  },
  {
    path: 'catalogo/:codigo',
    title: 'Generar reporte | Exodia',
    data: { navId: 'reports-catalog' },
    loadComponent: () => import('./reporte-form-page.component').then(m => m.ReporteFormPageComponent),
  },
  {
    path: 'trabajos',
    title: 'Mis trabajos de reportes | Exodia',
    data: { navId: 'reports-jobs' },
    loadComponent: () => import('./reportes-trabajos-page.component').then(m => m.ReportesTrabajosPageComponent),
  },
  { path: '', redirectTo: 'catalogo', pathMatch: 'full' as const },
] satisfies Routes;
