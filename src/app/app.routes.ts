import { Routes } from '@angular/router';
import { authGuard, guestGuard, restrictedGuard } from '@core/guards/auth.guard';
import { permissionGuard } from '@core/guards/permission.guard';
import { CATALOGO_PANTALLAS, sectionActions } from '@core/constants/navigation.constants';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    title: 'Iniciar sesión | Exodia',
    loadComponent: () => import('./features/login/login.component').then(m => m.LoginComponent),
  },
  {
    path: 'recuperar',
    title: 'Recuperar contraseña | Exodia',
    loadComponent: () => import('./features/acceso/recuperar-page.component').then(m => m.RecuperarPageComponent),
  },
  {
    path: 'restablecer',
    title: 'Restablecer contraseña | Exodia',
    loadComponent: () => import('./features/acceso/restablecer-page.component').then(m => m.RestablecerPageComponent),
  },
  {
    path: 'activar',
    title: 'Activar acceso | Exodia',
    loadComponent: () => import('./features/acceso/activar-page.component').then(m => m.ActivarPageComponent),
  },
  {
    path: 'verificacion-obligatoria',
    canActivate: [restrictedGuard],
    title: 'Verificación en dos pasos | Exodia',
    loadComponent: () => import('./features/cuenta/restricted-page.component').then(m => m.RestrictedPageComponent),
  },
  {
    path: 'invitacion',
    title: 'Invitación | Exodia',
    loadComponent: () => import('./features/invitacion/invitacion-page.component').then(m => m.InvitacionPageComponent),
  },
  {
    path: '',
    loadComponent: () => import('./layout/layout.component').then(m => m.LayoutComponent),
    canActivate: [authGuard],
    canActivateChild: [authGuard],
    children: [
      {
        path: 'inicio',
        title: 'Inicio | Exodia',
        loadComponent: () => import('./features/inicio/inicio-page.component').then(m => m.InicioPageComponent),
      },
      {
        path: 'e/:codigo',
        title: 'Abrir código | Exodia',
        loadComponent: () => import('./features/enlace/enlace-codigo.component').then(m => m.EnlaceCodigoComponent),
      },
      {
        path: 'inventario',
        // The lot detail is reached from documents, so it has no menu option of its own.
        canMatch: [permissionGuard(...sectionActions('inventario'), 'inventario.lote.consultar')],
        loadChildren: () => import('./features/inventario/inventario.routes'),
      },
      {
        path: 'operaciones',
        canMatch: [permissionGuard(...sectionActions('operaciones'))],
        loadChildren: () => import('./features/operaciones/operaciones.routes'),
      },
      {
        path: 'catalogos',
        canMatch: [permissionGuard(...sectionActions('catalogos'))],
        loadChildren: () => import('./features/catalogos/catalogos.routes'),
      },
      {
        path: 'catalogo',
        canMatch: [permissionGuard(...CATALOGO_PANTALLAS.productos, ...CATALOGO_PANTALLAS.terceros, ...CATALOGO_PANTALLAS.unidades)],
        loadChildren: () => import('./features/catalogo/catalogo.routes'),
      },
      {
        path: 'compras',
        canMatch: [permissionGuard('compras.orden.consultar')],
        loadChildren: () => import('./features/compras/compras.routes'),
      },
      {
        path: 'finanzas',
        canMatch: [permissionGuard(...sectionActions('finanzas'))],
        loadChildren: () => import('./features/finanzas/finanzas.routes'),
      },
      {
        path: 'pagos',
        canMatch: [permissionGuard(...sectionActions('pagos'))],
        loadChildren: () => import('./features/pagos/pagos.routes'),
      },
      {
        path: 'cajas',
        canMatch: [permissionGuard(...sectionActions('cajas'))],
        loadChildren: () => import('./features/cajas/cajas.routes'),
      },
      {
        path: 'tesoreria',
        canMatch: [permissionGuard(...sectionActions('tesoreria'))],
        loadChildren: () => import('./features/tesoreria/tesoreria.routes'),
      },
      {
        path: 'contabilidad',
        canMatch: [permissionGuard(...sectionActions('contabilidad'))],
        loadChildren: () => import('./features/contabilidad/contabilidad.routes'),
      },
      {
        path: 'tributacion',
        canMatch: [permissionGuard(...sectionActions('tributacion'))],
        loadChildren: () => import('./features/tributacion/tributacion.routes'),
      },
      {
        path: 'activos',
        canMatch: [permissionGuard(...sectionActions('activos'))],
        loadChildren: () => import('./features/activos/activos.routes'),
      },
      {
        path: 'financiamiento',
        canMatch: [permissionGuard(...sectionActions('financiamiento'))],
        loadChildren: () => import('./features/financiamiento/financiamiento.routes'),
      },
      {
        path: 'ventas',
        canMatch: [permissionGuard(...sectionActions('ventas'))],
        loadChildren: () => import('./features/ventas/ventas.routes'),
      },
      {
        path: 'facturacion',
        canMatch: [permissionGuard('facturacion.dte.listar', 'facturacion.receptor.consultar', 'facturacion.emisor.consultar')],
        loadChildren: () => import('./features/facturacion/facturacion.routes'),
      },
      {
        path: 'presupuestos',
        canMatch: [permissionGuard('presupuestos.presupuesto.consultar')],
        loadChildren: () => import('./features/presupuestos/presupuestos.routes'),
      },
      {
        path: 'costos',
        canMatch: [permissionGuard('costos.destino.consultar', 'costos.rentabilidad.consultar')],
        loadChildren: () => import('./features/costos/costos.routes'),
      },
      {
        path: 'planificacion',
        canMatch: [permissionGuard('planificacion.escenario.consultar')],
        loadChildren: () => import('./features/planificacion/planificacion.routes'),
      },
      {
        path: 'consolidacion',
        canMatch: [permissionGuard('consolidacion.grupo.consultar', 'consolidacion.balanza.enviar')],
        loadChildren: () => import('./features/consolidacion/consolidacion.routes'),
      },
      {
        path: 'importacion',
        canMatch: [permissionGuard(...sectionActions('herramientas'))],
        loadChildren: () => import('./features/importacion/importacion.routes'),
      },
      {
        path: 'reportes',
        canMatch: [permissionGuard(...sectionActions('reportes'))],
        loadChildren: () => import('./features/reportes/reportes.routes'),
      },
      {
        path: 'notificaciones',
        loadChildren: () => import('./features/notificaciones/notificaciones.routes'),
      },
      {
        path: 'cuenta',
        loadChildren: () => import('./features/cuenta/cuenta.routes'),
      },
      {
        path: 'administracion',
        loadChildren: () => import('./features/administracion/administracion.routes'),
      },
      { path: '', redirectTo: 'inicio', pathMatch: 'full' },
      { path: '**', redirectTo: 'inicio' },
    ],
  },
];
