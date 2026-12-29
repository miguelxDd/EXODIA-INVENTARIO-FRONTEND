import { Routes } from '@angular/router';
import { moduleGuard } from '@core/guards/module.guard';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: 'empresa',
    title: 'Empresa | Exodia',
    // Any session reads the branch tree; the page limits tabs and actions.
    data: { navId: 'admin-company' },
    loadComponent: () => import('./empresa/empresa-page.component').then(m => m.EmpresaPageComponent),
  },
  {
    path: 'marca',
    title: 'Marca | Exodia',
    canMatch: [moduleGuard('configuracion')],
    data: { navId: 'admin-brand' },
    loadComponent: () => import('./marca/marca-page.component').then(m => m.MarcaPageComponent),
  },
  {
    path: 'apariencia',
    title: 'Apariencia | Exodia',
    canMatch: [moduleGuard('configuracion')],
    data: { navId: 'admin-appearance' },
    loadComponent: () => import('./apariencia/apariencia-page.component').then(m => m.AparienciaPageComponent),
  },
  {
    path: 'documentos',
    title: 'Documentos e impresión | Exodia',
    canMatch: [permissionGuard('facturacion.plantilla.consultar')],
    data: { navId: 'admin-documents' },
    loadComponent: () => import('./documentos/documentos-impresion-page.component').then(m => m.DocumentosImpresionPageComponent),
  },
  {
    path: 'usuarios',
    title: 'Usuarios | Exodia',
    canMatch: [permissionGuard('accesos.usuario.consultar')],
    data: { navId: 'admin-users' },
    loadComponent: () => import('./usuarios/usuarios-page.component').then(m => m.UsuariosPageComponent),
  },
  {
    path: 'auditoria',
    title: 'Auditoría de accesos | Exodia',
    canMatch: [permissionGuard('accesos.auditoria.consultar')],
    data: { navId: 'admin-audit' },
    loadComponent: () => import('./auditoria/auditoria-page.component').then(m => m.AuditoriaPageComponent),
  },
  {
    path: 'seguridad',
    title: 'Seguridad | Exodia',
    canMatch: [permissionGuard('accesos.politica.gestionar')],
    data: { navId: 'admin-security' },
    loadComponent: () => import('./seguridad/seguridad-page.component').then(m => m.SeguridadPageComponent),
  },
  {
    path: 'plataforma/empresas',
    title: 'Empresas de la plataforma | Exodia',
    canMatch: [moduleGuard('configuracion'), moduleGuard('alta_empresas')],
    data: { navId: 'admin-platform' },
    loadComponent: () => import('./plataforma/plataforma-empresas-page.component').then(m => m.PlataformaEmpresasPageComponent),
  },
  { path: '', redirectTo: 'empresa', pathMatch: 'full' as const },
] satisfies Routes;
