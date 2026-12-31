import { TestBed } from '@angular/core/testing';
import { Route, Router, UrlSegment } from '@angular/router';
import { APP_NAVIGATION_ITEMS } from '@core/constants';
import { SessionService } from '@core/services';
import routes from './notificaciones.routes';

describe('Permissions of Notificaciones', () => {
  const session = (actions: string[]) => {
    const canAny = (...required: string[]) => required.some(action => actions.includes(action));
    return {
      active: () => ({}),
      canAny,
      canOpen: (item: { requires: string | readonly string[] }) => canAny(...[item.requires].flat()),
      companyName: () => 'Empresa',
      deniedNotice: { set: () => undefined },
      accountOnly: () => false,
    };
  };
  const READS = ['plantilla', 'regla', 'remitente', 'envio'].map(r => `notificaciones.${r}.consultar`);
  const FAILED = 'notificaciones.evento_fallido.gestionar';
  const menu = (actions: string[]) => {
    const current = session(actions);
    return APP_NAVIGATION_ITEMS.filter(item => item.id.startsWith('notifications-') && current.canOpen(item)).map(item => item.id);
  };
  const opens = (path: string, actions: string[]) => {
    TestBed.resetTestingModule().configureTestingModule({
      providers: [
        { provide: SessionService, useValue: session(actions) },
        { provide: Router, useValue: { createUrlTree: () => 'denied' } },
      ],
    });
    const route = (routes as Route[]).find(r => r.path === path)!;
    return (route.canMatch ?? []).every(guard => TestBed.runInInjectionContext(
      () => (guard as (r: Route, s: UrlSegment[]) => unknown)(route, [])) === true);
  };

  it('should show each option with its action', () => {
    expect(menu([])).toEqual([]);
    expect(menu(READS)).toEqual([
      'notifications-templates', 'notifications-rules', 'notifications-sender', 'notifications-sends',
    ]);
    expect(menu([FAILED])).toEqual(['notifications-failed']);
  });

  it('should keep the inbox and the preferences open to any session', () => {
    expect(opens('', [])).toBeTrue();
    expect(opens('preferencias', [])).toBeTrue();
  });

  it('should guard the administration screens', () => {
    expect(opens('envios', [])).toBeFalse();
    expect(opens('envios', READS)).toBeTrue();
    expect(opens('eventos-fallidos', READS)).toBeFalse();
    expect(opens('eventos-fallidos', [FAILED])).toBeTrue();
  });
});
