import { Routes } from '@angular/router';

export default [
  {
    path: 'documentos',
    title: 'Documentos | Exodia',
    data: { navId: 'billing-documents' },
    loadComponent: () => import('./documentos/documentos-page.component').then(m => m.DocumentosPageComponent),
  },
  {
    path: 'receptores',
    title: 'Receptores | Exodia',
    data: { navId: 'billing-receivers' },
    loadComponent: () => import('./receptores/receptores-page.component').then(m => m.ReceptoresPageComponent),
  },
  {
    path: 'emisor',
    title: 'Emisor | Exodia',
    data: { navId: 'billing-issuer' },
    loadComponent: () => import('./emisor/emisor-page.component').then(m => m.EmisorPageComponent),
  },
  { path: '', redirectTo: 'documentos', pathMatch: 'full' as const },
] satisfies Routes;
