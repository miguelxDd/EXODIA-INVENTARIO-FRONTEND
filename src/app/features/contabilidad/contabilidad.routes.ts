import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: 'plan',
    title: 'Plan de cuentas | Exodia',
    data: { navId: 'accounting-plan' },
    canMatch: [permissionGuard('contabilidad.plan.consultar')],
    loadComponent: () => import('./plan/plan-page.component').then(m => m.PlanPageComponent),
  },
  {
    path: 'libros',
    title: 'Libros y períodos | Exodia',
    data: { navId: 'accounting-books' },
    canMatch: [permissionGuard('contabilidad.plan.consultar')],
    loadComponent: () => import('./libros/libros-page.component').then(m => m.LibrosPageComponent),
  },
  {
    path: 'dimensiones',
    title: 'Centros de costo | Exodia',
    data: { navId: 'accounting-dimensions' },
    canMatch: [permissionGuard('contabilidad.plan.consultar')],
    loadComponent: () => import('./dimensiones/dimensiones-page.component').then(m => m.DimensionesPageComponent),
  },
  {
    path: 'partidas',
    title: 'Partidas | Exodia',
    data: { navId: 'accounting-entries' },
    canMatch: [permissionGuard('contabilidad.partida.consultar')],
    children: [
      {
        path: '',
        loadComponent: () => import('./partidas/partidas-page.component').then(m => m.PartidasPageComponent),
      },
      {
        path: 'nueva',
        title: 'Nueva partida | Exodia',
        canMatch: [permissionGuard('contabilidad.partida.crear')],
        loadComponent: () => import('./partidas/partida-form-page.component').then(m => m.PartidaFormPageComponent),
      },
      {
        path: ':id/editar',
        title: 'Editar partida | Exodia',
        canMatch: [permissionGuard('contabilidad.partida.crear')],
        loadComponent: () => import('./partidas/partida-form-page.component').then(m => m.PartidaFormPageComponent),
      },
      {
        path: ':id',
        title: 'Partida | Exodia',
        loadComponent: () => import('./partidas/partida-detail-page.component').then(m => m.PartidaDetailPageComponent),
      },
    ],
  },
  {
    path: 'periodos/:id',
    title: 'Cierre de período | Exodia',
    data: { navId: 'accounting-books' },
    canMatch: [permissionGuard('contabilidad.plan.consultar')],
    loadComponent: () => import('./cierre/cierre-page.component').then(m => m.CierrePageComponent),
  },
  {
    path: 'consultas',
    title: 'Diario, mayor y balanza | Exodia',
    data: { navId: 'accounting-ledger' },
    canMatch: [permissionGuard('contabilidad.reporte.consultar')],
    loadComponent: () => import('./consultas/consultas-page.component').then(m => m.ConsultasPageComponent),
  },
  {
    path: 'estados',
    title: 'Estados financieros | Exodia',
    data: { navId: 'accounting-statements' },
    canMatch: [permissionGuard('contabilidad.reporte.consultar')],
    loadComponent: () => import('./estados/estados-page.component').then(m => m.EstadosPageComponent),
  },
  {
    path: 'reglas',
    title: 'Reglas contables | Exodia',
    data: { navId: 'accounting-rules' },
    canMatch: [permissionGuard('contabilidad.regla.consultar')],
    loadComponent: () => import('./reglas/reglas-page.component').then(m => m.ReglasPageComponent),
  },
  {
    path: 'bandeja',
    title: 'Hechos recibidos | Exodia',
    data: { navId: 'accounting-inbox' },
    canMatch: [permissionGuard('contabilidad.posting.consultar')],
    loadComponent: () => import('./bandeja/bandeja-page.component').then(m => m.BandejaPageComponent),
  },
  {
    path: 'aperturas',
    title: 'Saldos de apertura | Exodia',
    data: { navId: 'accounting-openings' },
    canMatch: [permissionGuard('contabilidad.plan.consultar')],
    loadComponent: () => import('./aperturas/aperturas-page.component').then(m => m.AperturasPageComponent),
  },
  { path: '', redirectTo: 'plan', pathMatch: 'full' as const },
] satisfies Routes;
