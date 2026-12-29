import { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: 'Mi cuenta | Exodia',
    loadComponent: () => import('./perfil-page.component').then(m => m.PerfilPageComponent),
  },
  {
    path: 'seguridad',
    title: 'Seguridad de mi cuenta | Exodia',
    loadComponent: () => import('./seguridad-cuenta-page.component').then(m => m.SeguridadCuentaPageComponent),
  },
  {
    path: 'sesiones',
    title: 'Mis sesiones | Exodia',
    loadComponent: () => import('./sesiones-page.component').then(m => m.SesionesPageComponent),
  },
] satisfies Routes;
