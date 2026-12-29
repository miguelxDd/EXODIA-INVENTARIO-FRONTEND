import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: 'ordenes',
    title: 'Órdenes de compra | Exodia',
    data: { navId: 'purchasing-orders' },
    children: [
      {
        path: '',
        loadComponent: () => import('./ordenes/ordenes-list-page.component').then(m => m.OrdenesListPageComponent),
      },
      {
        path: 'nueva',
        canMatch: [permissionGuard('compras.orden.crear')],
        title: 'Nueva orden de compra | Exodia',
        loadComponent: () => import('./ordenes/orden-form-page.component').then(m => m.OrdenFormPageComponent),
      },
      {
        path: ':id/editar',
        canMatch: [permissionGuard('compras.orden.editar')],
        title: 'Editar orden de compra | Exodia',
        loadComponent: () => import('./ordenes/orden-form-page.component').then(m => m.OrdenFormPageComponent),
      },
      {
        path: ':id',
        title: 'Orden de compra | Exodia',
        loadComponent: () => import('./ordenes/orden-detail-page.component').then(m => m.OrdenDetailPageComponent),
      },
    ],
  },
  {
    path: 'por-aprobar',
    title: 'Por aprobar | Exodia',
    data: { navId: 'purchasing-approvals' },
    canMatch: [permissionGuard('compras.orden.aprobar')],
    loadComponent: () => import('./aprobaciones/por-aprobar-page.component').then(m => m.PorAprobarPageComponent),
  },
  {
    path: 'niveles',
    title: 'Niveles de aprobación | Exodia',
    data: { navId: 'purchasing-levels' },
    canMatch: [permissionGuard('compras.politica.gestionar')],
    loadComponent: () => import('./aprobaciones/niveles-page.component').then(m => m.NivelesPageComponent),
  },
  {
    path: 'tolerancias',
    title: 'Tolerancias de factura | Exodia',
    data: { navId: 'purchasing-tolerances' },
    canMatch: [permissionGuard('compras.politica.gestionar')],
    loadComponent: () => import('./aprobaciones/tolerancias-page.component').then(m => m.ToleranciasPageComponent),
  },
  {
    path: 'facturas',
    title: 'Facturas de proveedor | Exodia',
    data: { navId: 'purchasing-invoices' },
    canMatch: [permissionGuard('compras.factura.consultar')],
    loadComponent: () => import('./facturas/facturas-page.component').then(m => m.FacturasPageComponent),
  },
  {
    path: 'facturas/nueva',
    title: 'Registrar factura | Exodia',
    data: { navId: 'purchasing-invoices' },
    canMatch: [permissionGuard('compras.factura.registrar')],
    loadComponent: () => import('./facturas/factura-form-page.component').then(m => m.FacturaFormPageComponent),
  },
  {
    path: 'facturas/:id',
    title: 'Factura de proveedor | Exodia',
    data: { navId: 'purchasing-invoices' },
    canMatch: [permissionGuard('compras.factura.consultar')],
    loadComponent: () => import('./facturas/factura-detail-page.component').then(m => m.FacturaDetailPageComponent),
  },
  {
    path: 'devoluciones',
    title: 'Devoluciones a proveedores | Exodia',
    data: { navId: 'purchasing-returns' },
    canMatch: [permissionGuard('compras.devolucion.consultar')],
    loadComponent: () => import('./devoluciones/devoluciones-page.component').then(m => m.DevolucionesPageComponent),
  },
  {
    path: 'devoluciones/nueva',
    title: 'Devolver al proveedor | Exodia',
    data: { navId: 'purchasing-returns' },
    canMatch: [permissionGuard('compras.devolucion.crear')],
    loadComponent: () => import('./devoluciones/devolucion-form-page.component').then(m => m.DevolucionFormPageComponent),
  },
  {
    path: 'devoluciones/:id',
    title: 'Devolución a proveedor | Exodia',
    data: { navId: 'purchasing-returns' },
    canMatch: [permissionGuard('compras.devolucion.consultar')],
    loadComponent: () => import('./devoluciones/devolucion-detail-page.component').then(m => m.DevolucionDetailPageComponent),
  },
  { path: '', redirectTo: 'ordenes', pathMatch: 'full' as const },
] satisfies Routes;
