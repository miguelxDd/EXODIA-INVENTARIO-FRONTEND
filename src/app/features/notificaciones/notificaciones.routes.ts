import { Routes } from '@angular/router';
import { moduleGuard } from '@core/guards/module.guard';

const manage = [moduleGuard('notificaciones')];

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
    canMatch: manage,
    data: { navId: 'notifications-templates' },
    loadComponent: () => import('./plantillas/plantillas-page.component').then(m => m.PlantillasPageComponent),
  },
  {
    path: 'reglas',
    title: 'Reglas de destinatarios | Exodia',
    canMatch: manage,
    data: { navId: 'notifications-rules' },
    loadComponent: () => import('./reglas/reglas-page.component').then(m => m.ReglasPageComponent),
  },
  {
    path: 'remitente',
    title: 'Remitente | Exodia',
    canMatch: manage,
    data: { navId: 'notifications-sender' },
    loadComponent: () => import('./remitente/remitente-page.component').then(m => m.RemitentePageComponent),
  },
  {
    path: 'envios',
    title: 'Envíos | Exodia',
    canMatch: manage,
    data: { navId: 'notifications-sends' },
    loadComponent: () => import('./envios/envios-page.component').then(m => m.EnviosPageComponent),
  },
  {
    path: 'eventos-fallidos',
    title: 'Eventos fallidos | Exodia',
    // The whole API of failed events is for administrators.
    canMatch: [...manage, moduleGuard('administracion')],
    data: { navId: 'notifications-failed' },
    loadComponent: () => import('./eventos/eventos-fallidos-page.component').then(m => m.EventosFallidosPageComponent),
  },
] satisfies Routes;
