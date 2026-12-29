import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: 'documentos',
    canMatch: [permissionGuard('facturacion.dte.listar')],
    title: 'Documentos | Exodia',
    data: { navId: 'billing-documents' },
    loadComponent: () => import('./documentos/documentos-page.component').then(m => m.DocumentosPageComponent),
  },
  {
    path: 'receptores',
    canMatch: [permissionGuard('facturacion.receptor.consultar')],
    title: 'Receptores | Exodia',
    data: { navId: 'billing-receivers' },
    loadComponent: () => import('./receptores/receptores-page.component').then(m => m.ReceptoresPageComponent),
  },
  {
    path: 'emisor',
    canMatch: [permissionGuard('facturacion.emisor.consultar')],
    title: 'Emisor | Exodia',
    data: { navId: 'billing-issuer' },
    loadComponent: () => import('./emisor/emisor-page.component').then(m => m.EmisorPageComponent),
  },
  { path: '', redirectTo: 'documentos', pathMatch: 'full' as const },
] satisfies Routes;
