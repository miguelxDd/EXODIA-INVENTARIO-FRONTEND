import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: 'cuentas',
    title: 'Cuentas financieras | Exodia',
    data: { navId: 'treasury-accounts' },
    canMatch: [permissionGuard('tesoreria.cuenta.consultar')],
    loadComponent: () => import('./cuentas-tesoreria-page.component').then(m => m.CuentasTesoreriaPageComponent),
  },
  {
    path: 'movimientos',
    title: 'Movimientos | Exodia',
    data: { navId: 'treasury-movements' },
    canMatch: [permissionGuard('tesoreria.movimiento.registrar', 'tesoreria.movimiento.aprobar')],
    loadComponent: () => import('./movimientos-page.component').then(m => m.MovimientosTesoreriaPageComponent),
  },
  {
    path: 'transferencias',
    title: 'Transferencias | Exodia',
    data: { navId: 'treasury-transfers' },
    canMatch: [permissionGuard('tesoreria.transferencia.registrar', 'tesoreria.transferencia.confirmar', 'tesoreria.movimiento.aprobar')],
    loadComponent: () => import('./transferencias-page.component').then(m => m.TransferenciasPageComponent),
  },
  {
    path: 'conciliacion',
    title: 'Conciliación bancaria | Exodia',
    data: { navId: 'treasury-reconciliation' },
    canMatch: [permissionGuard('tesoreria.conciliacion.gestionar')],
    loadComponent: () => import('./conciliacion-page.component').then(m => m.ConciliacionPageComponent),
  },
  {
    path: 'conciliacion/:id',
    title: 'Extracto | Exodia',
    data: { navId: 'treasury-reconciliation' },
    canMatch: [permissionGuard('tesoreria.conciliacion.gestionar')],
    loadComponent: () => import('./extracto-page.component').then(m => m.ExtractoPageComponent),
  },
  {
    path: 'cuadres',
    title: 'Cuadres | Exodia',
    data: { navId: 'treasury-matching' },
    canMatch: [permissionGuard('tesoreria.cuadre.consultar')],
    loadComponent: () => import('./cuadres-page.component').then(m => m.CuadresPageComponent),
  },
  {
    path: 'cuadres/:id',
    title: 'Cuadre | Exodia',
    data: { navId: 'treasury-matching' },
    canMatch: [permissionGuard('tesoreria.cuadre.consultar')],
    loadComponent: () => import('./cuadre-page.component').then(m => m.CuadrePageComponent),
  },
  { path: '', redirectTo: 'cuentas', pathMatch: 'full' as const },
] satisfies Routes;
