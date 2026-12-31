import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: '',
    canMatch: [permissionGuard('consolidacion.grupo.consultar')],
    title: 'Grupos de consolidación | Exodia',
    data: { navId: 'gestion-groups' },
    loadComponent: () => import('./grupos-page.component').then(m => m.GruposPageComponent),
  },
  {
    path: 'enviar',
    canMatch: [permissionGuard('consolidacion.balanza.enviar')],
    title: 'Enviar mi balanza | Exodia',
    data: { navId: 'gestion-send-balance' },
    loadComponent: () => import('./envio-page.component').then(m => m.EnvioPageComponent),
  },
  {
    path: ':id',
    canMatch: [permissionGuard('consolidacion.grupo.consultar')],
    title: 'Grupo de consolidación | Exodia',
    data: { navId: 'gestion-groups' },
    loadComponent: () => import('./grupo-page.component').then(m => m.GrupoPageComponent),
  },
] satisfies Routes;
