import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: 'recepciones',
    canMatch: [permissionGuard('inventario.recepcion.consultar')],
    loadComponent: () => import('./recepciones/recepciones-page.component').then(m => m.RecepcionesPageComponent),
  },
  {
    path: 'devoluciones',
    title: 'Devoluciones por despachar | Exodia',
    canMatch: [permissionGuard('inventario.devolucion_proveedor.despachar')],
    loadComponent: () => import('./devoluciones/despacho-devoluciones-page.component').then(m => m.DespachoDevolucionesPageComponent),
  },
  {
    path: 'transferencias',
    canMatch: [permissionGuard('inventario.transferencia.consultar')],
    loadComponent: () => import('./transferencias/transferencias-page.component').then(m => m.TransferenciasPageComponent),
  },
  {
    path: 'ajustes',
    canMatch: [permissionGuard('inventario.ajuste.consultar')],
    loadComponent: () => import('./ajustes/ajustes-page.component').then(m => m.AjustesPageComponent),
  },
  {
    path: 'picking',
    canMatch: [permissionGuard('inventario.picking.consultar')],
    loadComponent: () => import('./picking/picking-page.component').then(m => m.PickingPageComponent),
  },
  {
    path: 'conteos',
    canMatch: [permissionGuard('inventario.conteo.consultar')],
    loadComponent: () => import('./conteos/conteos-page.component').then(m => m.ConteosPageComponent),
  },
  {
    path: 'mermas',
    canMatch: [permissionGuard('inventario.merma.consultar')],
    title: 'Merma | Exodia',
    loadComponent: () => import('./mermas/mermas-page.component').then(m => m.MermasPageComponent),
  },
  { path: '', redirectTo: 'recepciones', pathMatch: 'full' as const },
] satisfies Routes;
