import { Routes } from '@angular/router';

export default [
  {
    path: 'stock',
    loadComponent: () => import('./stock/stock-page.component').then(m => m.StockPageComponent),
  },
  {
    path: 'existencias',
    title: 'Existencias por ubicación | Exodia',
    loadComponent: () => import('./existencias/existencias-page.component').then(m => m.ExistenciasPageComponent),
  },
  {
    path: 'lotes',
    title: 'Existencias por lote | Exodia',
    loadComponent: () => import('./lotes/lot-stock-page.component').then(m => m.LotStockPageComponent),
  },
  {
    path: 'lotes/:id',
    title: 'Lote | Exodia',
    loadComponent: () => import('./lotes/lot-detail-page.component').then(m => m.LotDetailPageComponent),
  },
  {
    path: 'kardex',
    loadComponent: () => import('./kardex/kardex-page.component').then(m => m.KardexPageComponent),
  },
  {
    path: 'maximos-minimos',
    title: 'Máximos y mínimos | Exodia',
    loadComponent: () => import('./maximos-minimos/min-max-page.component').then(m => m.MinMaxPageComponent),
  },
  { path: '', redirectTo: 'stock', pathMatch: 'full' as const },
] satisfies Routes;
