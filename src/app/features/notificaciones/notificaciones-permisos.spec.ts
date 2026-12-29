import { TestBed } from '@angular/core/testing';
import { Route, Router, UrlSegment } from '@angular/router';
import { APP_NAVIGATION_ITEMS } from '@core/constants';
import { ACCIONES, type AccionCodigo } from '@core/constants/acciones.generated';
import { SessionService } from '@core/services';
import routes from './notificaciones.routes';

describe('Permissions of Notificaciones', () => {
  const session = (modules: string[], admin: boolean) => {
    const can = (permission: string) => {
      const rule = ACCIONES[permission as AccionCodigo];
      if (rule) return (!rule.administrador || admin) && rule.modulos.some(module => modules.includes(module));
      return permission === 'administracion' ? admin : modules.includes(permission);
    };
    return {
      can,
      canOpen: (item: { module: string; adminOnly?: boolean; requires?: string | readonly string[] }) =>
        item.requires ? [item.requires].flat().some(can) : can(item.module) && (!item.adminOnly || admin),
      companyName: () => 'Empresa',
      deniedNotice: { set: () => undefined },
      accountOnly: () => false,
    };
  };
  const menu = (modules: string[], admin: boolean) => {
    const current = session(modules, admin);
    return APP_NAVIGATION_ITEMS.filter(item => item.id.startsWith('notifications-') && current.canOpen(item)).map(item => item.id);
  };
  const opens = (path: string, modules: string[], admin: boolean) => {
    TestBed.resetTestingModule().configureTestingModule({
      providers: [
        { provide: SessionService, useValue: session(modules, admin) },
        { provide: Router, useValue: { createUrlTree: () => 'denied' } },
      ],
    });
    const route = (routes as Route[]).find(r => r.path === path)!;
    return (route.canMatch ?? []).every(guard => TestBed.runInInjectionContext(
      () => (guard as (r: Route, s: UrlSegment[]) => unknown)(route, [])) === true);
  };

  it('should show the menu by module and failed events only to administrators', () => {
    expect(menu([], true)).toEqual([]);
    expect(menu(['notificaciones'], false)).toEqual([
      'notifications-templates', 'notifications-rules', 'notifications-sender', 'notifications-sends',
    ]);
    expect(menu(['notificaciones'], true)).toContain('notifications-failed');
  });

  it('should keep the inbox and the preferences open to any session', () => {
    expect(opens('', [], false)).toBeTrue();
    expect(opens('preferencias', [], false)).toBeTrue();
  });

  it('should guard the administration screens', () => {
    expect(opens('envios', [], true)).toBeFalse();
    expect(opens('envios', ['notificaciones'], false)).toBeTrue();
    expect(opens('eventos-fallidos', ['notificaciones'], false)).toBeFalse();
    expect(opens('eventos-fallidos', ['notificaciones'], true)).toBeTrue();
  });
});
