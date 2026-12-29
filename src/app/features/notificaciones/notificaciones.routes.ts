import { Routes } from '@angular/router';
import { permissionGuard } from '@core/guards/permission.guard';

export default [
  {
    path: '',
    pathMatch: 'full' as const,
    title: 'Notificaciones | Exodia',
    loadComponent: () => import('./bandeja/bandeja-page.component').then(m => m.BandejaPageComponent),
  },
  {
    path: 'preferencias',
    title: 'Preferencias de avisos | Exodia',
    loadComponent: () => import('./preferencias/preferencias-page.component').then(m => m.PreferenciasPageComponent),
  },
  {
    path: 'plantillas',
    title: 'Plantillas de avisos | Exodia',
    canMatch: [permissionGuard('notificaciones.plantilla.consultar')],
    data: { navId: 'notifications-templates' },
    loadComponent: () => import('./plantillas/plantillas-page.component').then(m => m.PlantillasPageComponent),
  },
  {
    path: 'reglas',
    title: 'Reglas de destinatarios | Exodia',
    canMatch: [permissionGuard('notificaciones.regla.consultar')],
    data: { navId: 'notifications-rules' },
    loadComponent: () => import('./reglas/reglas-page.component').then(m => m.ReglasPageComponent),
  },
  {
    path: 'remitente',
    title: 'Remitente | Exodia',
    canMatch: [permissionGuard('notificaciones.remitente.consultar')],
    data: { navId: 'notifications-sender' },
    loadComponent: () => import('./remitente/remitente-page.component').then(m => m.RemitentePageComponent),
  },
  {
    path: 'envios',
    title: 'Envíos | Exodia',
    canMatch: [permissionGuard('notificaciones.envio.consultar')],
    data: { navId: 'notifications-sends' },
    loadComponent: () => import('./envios/envios-page.component').then(m => m.EnviosPageComponent),
  },
  {
    path: 'eventos-fallidos',
    title: 'Eventos fallidos | Exodia',
    canMatch: [permissionGuard('notificaciones.evento_fallido.gestionar')],
    data: { navId: 'notifications-failed' },
    loadComponent: () => import('./eventos/eventos-fallidos-page.component').then(m => m.EventosFallidosPageComponent),
  },
] satisfies Routes;
