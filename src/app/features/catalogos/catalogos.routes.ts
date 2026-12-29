import { inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: 'bodegas',
    canMatch: [permissionGuard('inventario.bodega.gestionar', 'inventario.stock.consultar')],
    loadComponent: () => import('./bodegas/bodegas-page.component').then(m => m.BodegasPageComponent),
  },
  {
    path: 'ubicaciones',
    redirectTo: ({ queryParams }) => inject(Router).createUrlTree(['/catalogos/estructura'], {
      queryParams: { ...queryParams, vista: 'ubicaciones' },
    }),
  },
  {
    path: 'estructura',
    canMatch: [permissionGuard('inventario.estructura.consultar', 'inventario.ubicacion.consultar')],
    loadComponent: () => import('./estructura/estructura-page.component').then(m => m.EstructuraPageComponent),
  },
  { path: 'unidades', redirectTo: '/catalogo/unidades' },
  {
    path: 'lotes',
    canMatch: [permissionGuard('inventario.lote.consultar')],
    loadComponent: () => import('./lotes/lotes-page.component').then(m => m.LotesPageComponent),
  },
  {
    path: 'motivos-ajuste',
    canMatch: [permissionGuard('inventario.parametro.consultar')],
    title: 'Motivos de ajuste | Exodia',
    loadComponent: () => import('./motivos-ajuste/adjustment-reasons-page.component').then(m => m.AdjustmentReasonsPageComponent),
  },
  {
    path: 'codigos',
    canMatch: [permissionGuard('inventario.etiqueta.imprimir')],
    loadComponent: () => import('./codigos/codigos-page.component').then(m => m.CodigosPageComponent),
  },
  {
    path: 'configuracion',
    canMatch: [permissionGuard('inventario.parametro.consultar')],
    title: 'Configuración de Inventario | Exodia',
    loadComponent: () => import('./configuracion/inventory-settings-page.component').then(m => m.InventorySettingsPageComponent),
  },
  { path: '', redirectTo: 'bodegas', pathMatch: 'full' as const },
] satisfies Routes;
