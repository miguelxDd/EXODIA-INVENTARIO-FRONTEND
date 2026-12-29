import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';
import { unsavedTemplateGuard } from './personalizacion/unsaved-template.guard';

export default [
  {
    path: 'catalogo',
    canMatch: [permissionGuard('reportes.reporte.consultar')],
    title: 'Catálogo de reportes | Exodia',
    data: { navId: 'reports-catalog' },
    loadComponent: () => import('./reportes-catalogo-page.component').then(m => m.ReportesCatalogoPageComponent),
  },
  {
    path: 'catalogo/:codigo',
    canMatch: [permissionGuard('reportes.trabajo.crear')],
    title: 'Generar reporte | Exodia',
    data: { navId: 'reports-catalog' },
    loadComponent: () => import('./reporte-form-page.component').then(m => m.ReporteFormPageComponent),
  },
  {
    path: 'trabajos',
    canMatch: [permissionGuard('reportes.trabajo.consultar')],
    title: 'Mis trabajos de reportes | Exodia',
    data: { navId: 'reports-jobs' },
    loadComponent: () => import('./reportes-trabajos-page.component').then(m => m.ReportesTrabajosPageComponent),
  },
  {
    path: 'personalizacion',
    title: 'Personalización de reportes | Exodia',
    canMatch: [permissionGuard('reportes.plantilla.gestionar')],
    canDeactivate: [unsavedTemplateGuard],
    data: { navId: 'reports-templates' },
    loadComponent: () => import('./personalizacion/reportes-personalizacion-page.component')
      .then(m => m.ReportesPersonalizacionPageComponent),
  },
  { path: '', redirectTo: 'catalogo', pathMatch: 'full' as const },
] satisfies Routes;
