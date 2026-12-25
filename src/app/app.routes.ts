import { Routes } from '@angular/router';
import { authGuard, guestGuard } from '@core/guards/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    title: 'Iniciar sesión | Exodia',
    loadComponent: () => import('./features/login/login.component').then(m => m.LoginComponent),
  },
  {
    path: '',
    loadComponent: () => import('./layout/layout.component').then(m => m.LayoutComponent),
    canActivate: [authGuard],
    canActivateChild: [authGuard],
    children: [
      {
        path: 'inventario',
        loadChildren: () => import('./features/inventario/inventario.routes'),
      },
      {
        path: 'operaciones',
        loadChildren: () => import('./features/operaciones/operaciones.routes'),
      },
      {
        path: 'catalogos',
        loadChildren: () => import('./features/catalogos/catalogos.routes'),
      },
      { path: '', redirectTo: 'inventario/stock', pathMatch: 'full' },
    ],
  },
];
