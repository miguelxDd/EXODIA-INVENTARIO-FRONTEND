import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: 'mi-turno',
    title: 'Mi turno | Exodia',
    data: { navId: 'cash-shift' },
    canMatch: [permissionGuard('tesoreria.turno.operar')],
    loadComponent: () => import('./mi-turno-page.component').then(m => m.MiTurnoPageComponent),
  },
  {
    path: 'turnos',
    title: 'Turnos de caja | Exodia',
    data: { navId: 'cash-shifts' },
    canMatch: [permissionGuard('tesoreria.turno.consultar', 'tesoreria.arqueo.aprobar')],
    loadComponent: () => import('./turnos-page.component').then(m => m.TurnosPageComponent),
  },
  {
    path: 'turnos/:id',
    title: 'Turno de caja | Exodia',
    data: { navId: 'cash-shifts' },
    canMatch: [permissionGuard('tesoreria.turno.consultar', 'tesoreria.arqueo.aprobar')],
    loadComponent: () => import('./turno-page.component').then(m => m.TurnoPageComponent),
  },
  {
    path: 'chica',
    title: 'Caja chica | Exodia',
    data: { navId: 'petty-cash' },
    canMatch: [permissionGuard('tesoreria.cajachica.consultar', 'tesoreria.cajachica.gestionar', 'tesoreria.cajachica.aprobar')],
    loadComponent: () => import('./caja-chica-page.component').then(m => m.CajaChicaPageComponent),
  },
  {
    path: 'chica/:id',
    title: 'Fondo de caja chica | Exodia',
    data: { navId: 'petty-cash' },
    canMatch: [permissionGuard('tesoreria.cajachica.consultar', 'tesoreria.cajachica.gestionar', 'tesoreria.cajachica.aprobar')],
    loadComponent: () => import('./fondo-page.component').then(m => m.FondoPageComponent),
  },
  { path: '', redirectTo: 'mi-turno', pathMatch: 'full' as const },
] satisfies Routes;
