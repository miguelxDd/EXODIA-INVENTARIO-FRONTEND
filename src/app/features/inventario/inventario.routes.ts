import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: 'stock',
    canMatch: [permissionGuard('inventario.stock.consultar')],
    loadComponent: () => import('./stock/stock-page.component').then(m => m.StockPageComponent),
  },
  {
    path: 'existencias',
    canMatch: [permissionGuard('inventario.stock.consultar')],
    title: 'Existencias por ubicación | Exodia',
    loadComponent: () => import('./existencias/existencias-page.component').then(m => m.ExistenciasPageComponent),
  },
  {
    path: 'lotes',
    canMatch: [permissionGuard('inventario.stock.consultar')],
    title: 'Existencias por lote | Exodia',
    loadComponent: () => import('./lotes/lot-stock-page.component').then(m => m.LotStockPageComponent),
  },
  {
    path: 'lotes/:id',
    canMatch: [permissionGuard('inventario.lote.consultar')],
    title: 'Lote | Exodia',
    loadComponent: () => import('./lotes/lot-detail-page.component').then(m => m.LotDetailPageComponent),
  },
  {
    path: 'kardex',
    canMatch: [permissionGuard('inventario.kardex.consultar')],
    loadComponent: () => import('./kardex/kardex-page.component').then(m => m.KardexPageComponent),
  },
  {
    path: 'reservas',
    canMatch: [permissionGuard('inventario.reserva.consultar')],
    title: 'Reservas | Exodia',
    loadComponent: () => import('./reservas/reservations-page.component').then(m => m.ReservationsPageComponent),
  },
  {
    path: 'conciliacion',
    canMatch: [permissionGuard('inventario.conciliacion.consultar')],
    title: 'Cuadre del inventario | Exodia',
    loadComponent: () => import('./conciliacion/reconciliation-page.component').then(m => m.ReconciliationPageComponent),
  },
  {
    path: 'maximos-minimos',
    canMatch: [permissionGuard('inventario.parametro.consultar')],
    title: 'Máximos y mínimos | Exodia',
    loadComponent: () => import('./maximos-minimos/min-max-page.component').then(m => m.MinMaxPageComponent),
  },
  { path: '', redirectTo: 'stock', pathMatch: 'full' as const },
] satisfies Routes;
