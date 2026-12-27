import { Routes } from '@angular/router';

export default [
  {
    path: 'bodegas',
    loadComponent: () => import('./bodegas/bodegas-page.component').then(m => m.BodegasPageComponent),
  },
  {
    path: 'ubicaciones',
    loadComponent: () => import('./ubicaciones/ubicaciones-page.component').then(m => m.UbicacionesPageComponent),
  },
  {
    path: 'estructura',
    loadComponent: () => import('./estructura/estructura-page.component').then(m => m.EstructuraPageComponent),
  },
  { path: 'unidades', redirectTo: '/catalogo/unidades' },
  {
    path: 'lotes',
    loadComponent: () => import('./lotes/lotes-page.component').then(m => m.LotesPageComponent),
  },
  {
    path: 'codigos',
    loadComponent: () => import('./codigos/codigos-page.component').then(m => m.CodigosPageComponent),
  },
  {
    path: 'configuracion',
    title: 'Configuración de Inventario | Exodia',
    loadComponent: () => import('./configuracion/inventory-settings-page.component').then(m => m.InventorySettingsPageComponent),
  },
  { path: '', redirectTo: 'bodegas', pathMatch: 'full' as const },
] satisfies Routes;
