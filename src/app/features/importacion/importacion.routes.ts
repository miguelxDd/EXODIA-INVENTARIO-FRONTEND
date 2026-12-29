import { permissionGuard } from '@core/guards/permission.guard';
import { Routes } from '@angular/router';

export default [
  {
    path: 'nueva',
    canMatch: [permissionGuard('importacion.importacion.crear')],
    title: 'Importar datos | Exodia',
    data: { navId: 'import-new' },
    loadComponent: () => import('./importacion-nueva-page.component').then(m => m.ImportacionNuevaPageComponent),
  },
  {
    path: 'historial',
    canMatch: [permissionGuard('importacion.importacion.consultar')],
    title: 'Historial de importaciones | Exodia',
    data: { navId: 'import-history' },
    loadComponent: () => import('./importacion-list-page.component').then(m => m.ImportacionListPageComponent),
  },
  {
    path: ':id',
    canMatch: [permissionGuard('importacion.importacion.consultar')],
    title: 'Importación | Exodia',
    data: { navId: 'import-history' },
    loadComponent: () => import('./importacion-detail-page.component').then(m => m.ImportacionDetailPageComponent),
  },
  { path: '', redirectTo: 'historial', pathMatch: 'full' as const },
] satisfies Routes;
