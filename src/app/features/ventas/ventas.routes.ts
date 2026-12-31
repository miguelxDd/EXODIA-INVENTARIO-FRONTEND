import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: 'ventas',
    canMatch: [permissionGuard('ventas.venta.consultar')],
    title: 'Ventas | Exodia',
    data: { navId: 'sales-orders' },
    children: [
      {
        path: '',
        loadComponent: () => import('./ventas/ventas-list-page.component').then(m => m.VentasListPageComponent),
      },
      {
        path: 'nueva',
        canMatch: [permissionGuard('ventas.venta.crear')],
        title: 'Nueva venta | Exodia',
        loadComponent: () => import('./ventas/venta-form-page.component').then(m => m.VentaFormPageComponent),
      },
      {
        path: ':id/editar',
        canMatch: [permissionGuard('ventas.venta.editar')],
        title: 'Editar venta | Exodia',
        loadComponent: () => import('./ventas/venta-form-page.component').then(m => m.VentaFormPageComponent),
      },
      {
        path: ':id',
        title: 'Venta | Exodia',
        loadComponent: () => import('./ventas/venta-detail-page.component').then(m => m.VentaDetailPageComponent),
      },
    ],
  },
  {
    path: 'cotizaciones',
    canMatch: [permissionGuard('ventas.cotizacion.consultar')],
    title: 'Cotizaciones | Exodia',
    data: { navId: 'sales-quotes' },
    children: [
      {
        path: '',
        loadComponent: () => import('./cotizaciones/cotizaciones-list-page.component').then(m => m.CotizacionesListPageComponent),
      },
      {
        path: 'nueva',
        canMatch: [permissionGuard('ventas.cotizacion.gestionar')],
        title: 'Nueva cotización | Exodia',
        data: { documento: 'cotizacion' },
        loadComponent: () => import('./ventas/venta-form-page.component').then(m => m.VentaFormPageComponent),
      },
      {
        path: ':id/editar',
        canMatch: [permissionGuard('ventas.cotizacion.gestionar')],
        title: 'Editar cotización | Exodia',
        data: { documento: 'cotizacion' },
        loadComponent: () => import('./ventas/venta-form-page.component').then(m => m.VentaFormPageComponent),
      },
      {
        path: ':id',
        title: 'Cotización | Exodia',
        loadComponent: () => import('./cotizaciones/cotizacion-detail-page.component').then(m => m.CotizacionDetailPageComponent),
      },
    ],
  },
  {
    path: 'pedidos',
    canMatch: [permissionGuard('ventas.pedido.consultar')],
    title: 'Pedidos | Exodia',
    data: { navId: 'sales-backorders' },
    children: [
      {
        path: '',
        loadComponent: () => import('./pedidos/pedidos-list-page.component').then(m => m.PedidosListPageComponent),
      },
      {
        path: 'nuevo',
        canMatch: [permissionGuard('ventas.pedido.gestionar')],
        title: 'Nuevo pedido | Exodia',
        data: { documento: 'pedido' },
        loadComponent: () => import('./ventas/venta-form-page.component').then(m => m.VentaFormPageComponent),
      },
      {
        path: ':id/editar',
        canMatch: [permissionGuard('ventas.pedido.gestionar')],
        title: 'Editar pedido | Exodia',
        data: { documento: 'pedido' },
        loadComponent: () => import('./ventas/venta-form-page.component').then(m => m.VentaFormPageComponent),
      },
      {
        path: ':id',
        title: 'Pedido | Exodia',
        loadComponent: () => import('./pedidos/pedido-detail-page.component').then(m => m.PedidoDetailPageComponent),
      },
    ],
  },
  {
    path: 'rechazados',
    canMatch: [permissionGuard('ventas.fiscal.consultar')],
    title: 'Documentos por resolver | Exodia',
    data: { navId: 'sales-rejected' },
    loadComponent: () => import('./rechazados/rechazados-page.component').then(m => m.RechazadosPageComponent),
  },
  {
    path: 'precios',
    canMatch: [permissionGuard('ventas.precio.consultar')],
    title: 'Lista de precios | Exodia',
    data: { navId: 'sales-prices' },
    loadComponent: () => import('./precios/precios-page.component').then(m => m.PreciosPageComponent),
  },
  {
    path: 'listas-precios',
    canMatch: [permissionGuard('ventas.precio.consultar')],
    title: 'Listas de precios | Exodia',
    data: { navId: 'sales-prices' },
    loadComponent: () => import('./precios/listas-precios-page.component').then(m => m.ListasPreciosPageComponent),
  },
  {
    path: 'promociones',
    canMatch: [permissionGuard('ventas.promocion.consultar')],
    title: 'Promociones | Exodia',
    data: { navId: 'sales-promotions' },
    children: [
      {
        path: '',
        loadComponent: () => import('./promociones/promociones-list-page.component').then(m => m.PromocionesListPageComponent),
      },
      {
        path: 'nueva',
        canMatch: [permissionGuard('ventas.promocion.gestionar')],
        title: 'Nueva promoción | Exodia',
        loadComponent: () => import('./promociones/promocion-form-page.component').then(m => m.PromocionFormPageComponent),
      },
      {
        path: ':id',
        title: 'Promoción | Exodia',
        loadComponent: () => import('./promociones/promocion-form-page.component').then(m => m.PromocionFormPageComponent),
      },
    ],
  },
  {
    path: 'aprobaciones',
    canMatch: [permissionGuard('ventas.margen.autorizar', 'ventas.devolucion.aprobar', 'ventas.comision.aprobar')],
    title: 'Aprobaciones de ventas | Exodia',
    data: { navId: 'sales-approvals' },
    loadComponent: () => import('./gestion/aprobaciones-page.component').then(m => m.AprobacionesPageComponent),
  },
  {
    path: 'comisiones',
    canMatch: [permissionGuard('ventas.comision.consultar', 'ventas.comision.consultar_propia')],
    title: 'Comisiones | Exodia',
    data: { navId: 'sales-commissions' },
    loadComponent: () => import('./gestion/comisiones-page.component').then(m => m.ComisionesPageComponent),
  },
  {
    path: 'conciliacion',
    canMatch: [permissionGuard('ventas.conciliacion.consultar')],
    title: 'Conciliación de ventas | Exodia',
    data: { navId: 'sales-reconciliation' },
    loadComponent: () => import('./gestion/conciliacion-ventas-page.component').then(m => m.ConciliacionVentasPageComponent),
  },
  {
    path: 'configuracion',
    canMatch: [permissionGuard('ventas.configuracion.consultar')],
    title: 'Configuración de ventas | Exodia',
    data: { navId: 'sales-settings' },
    loadComponent: () => import('./gestion/configuracion-ventas-page.component').then(m => m.ConfiguracionVentasPageComponent),
  },
  { path: '', redirectTo: 'ventas', pathMatch: 'full' as const },
] satisfies Routes;
