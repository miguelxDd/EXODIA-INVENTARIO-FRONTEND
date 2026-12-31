import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: 'cobros',
    title: 'Cobros | Exodia',
    data: { navId: 'collect-intents' },
    canMatch: [permissionGuard('pagos.intencion.consultar')],
    loadComponent: () => import('./cobros-recaudo-page.component').then(m => m.CobrosRecaudoPageComponent),
  },
  {
    path: 'cobros/:id',
    title: 'Cobro | Exodia',
    data: { navId: 'collect-intents' },
    canMatch: [permissionGuard('pagos.intencion.consultar')],
    loadComponent: () => import('./cobro-recaudo-page.component').then(m => m.CobroRecaudoPageComponent),
  },
  {
    path: 'reembolsos',
    title: 'Reembolsos | Exodia',
    data: { navId: 'collect-refunds' },
    canMatch: [permissionGuard('pagos.intencion.consultar')],
    loadComponent: () => import('./reembolsos-page.component').then(m => m.ReembolsosPageComponent),
  },
  {
    path: 'liquidaciones',
    title: 'Liquidaciones | Exodia',
    data: { navId: 'collect-settlements' },
    canMatch: [permissionGuard('pagos.liquidacion.consultar')],
    loadComponent: () => import('./liquidaciones-page.component').then(m => m.LiquidacionesPageComponent),
  },
  {
    path: 'contracargos',
    title: 'Contracargos | Exodia',
    data: { navId: 'collect-disputes' },
    canMatch: [permissionGuard('pagos.disputa.consultar')],
    loadComponent: () => import('./contracargos-page.component').then(m => m.ContracargosPageComponent),
  },
  {
    path: 'cuentas',
    title: 'Cuentas de proveedor | Exodia',
    data: { navId: 'collect-accounts' },
    canMatch: [permissionGuard('pagos.cuenta.consultar')],
    loadComponent: () => import('./cuentas-proveedor-page.component').then(m => m.CuentasProveedorPageComponent),
  },
  { path: '', redirectTo: 'cobros', pathMatch: 'full' as const },
] satisfies Routes;
