import { Routes } from '@angular/router';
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
    canMatch: [permissionGuard('configuracion.marca.consultar')],
    data: { navId: 'admin-brand' },
    loadComponent: () => import('./marca/marca-page.component').then(m => m.MarcaPageComponent),
  },
  {
    path: 'apariencia',
    title: 'Apariencia | Exodia',
    canMatch: [permissionGuard('configuracion.apariencia.editar')],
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
    path: 'usuarios/:id',
    title: 'Usuario | Exodia',
    canMatch: [permissionGuard('accesos.usuario.consultar')],
    data: { navId: 'admin-users' },
    loadComponent: () => import('./usuarios/usuario-detalle-page.component').then(m => m.UsuarioDetallePageComponent),
  },
  {
    path: 'roles',
    title: 'Roles | Exodia',
    canMatch: [permissionGuard('accesos.rol.consultar')],
    data: { navId: 'admin-roles' },
    loadComponent: () => import('./roles/roles-page.component').then(m => m.RolesPageComponent),
  },
  {
    path: 'roles/nuevo',
    title: 'Nuevo rol | Exodia',
    canMatch: [permissionGuard('accesos.rol.gestionar')],
    data: { navId: 'admin-roles' },
    loadComponent: () => import('./roles/rol-editor-page.component').then(m => m.RolEditorPageComponent),
  },
  {
    path: 'roles/:id',
    title: 'Rol | Exodia',
    canMatch: [permissionGuard('accesos.rol.consultar')],
    data: { navId: 'admin-roles' },
    loadComponent: () => import('./roles/rol-editor-page.component').then(m => m.RolEditorPageComponent),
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
    canMatch: [permissionGuard('configuracion.empresa.consultar'), permissionGuard('configuracion.plataforma.consultar')],
    data: { navId: 'admin-platform' },
    loadComponent: () => import('./plataforma/plataforma-empresas-page.component').then(m => m.PlataformaEmpresasPageComponent),
  },
  {
    path: 'plataforma/empresas/nueva',
    title: 'Nueva empresa | Exodia',
    canMatch: [permissionGuard('configuracion.empresa.crear')],
    data: { navId: 'admin-platform' },
    loadComponent: () => import('./plataforma/company-wizard-page.component').then(m => m.CompanyWizardPageComponent),
  },
  {
    path: 'plataforma/empresas/:id',
    title: 'Ficha de empresa | Exodia',
    canMatch: [permissionGuard('configuracion.plataforma.consultar')],
    data: { navId: 'admin-platform' },
    loadComponent: () => import('./plataforma/company-file-page.component').then(m => m.CompanyFilePageComponent),
  },
  { path: '', redirectTo: 'empresa', pathMatch: 'full' as const },
] satisfies Routes;
