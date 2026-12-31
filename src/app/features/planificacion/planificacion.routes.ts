import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

const consultar = permissionGuard('planificacion.escenario.consultar');

export default [
  {
    path: '',
    canMatch: [consultar],
    title: 'Planificación financiera | Exodia',
    data: { navId: 'gestion-scenarios' },
    loadComponent: () => import('./escenarios-page.component').then(m => m.EscenariosPageComponent),
  },
  {
    path: 'rubros',
    canMatch: [consultar],
    title: 'Reglas de rubros | Exodia',
    data: { navId: 'gestion-scenarios' },
    loadComponent: () => import('./rubros-page.component').then(m => m.RubrosPageComponent),
  },
  {
    path: ':id',
    canMatch: [consultar],
    title: 'Escenario | Exodia',
    data: { navId: 'gestion-scenarios' },
    loadComponent: () => import('./escenario-page.component').then(m => m.EscenarioPageComponent),
  },
] satisfies Routes;
