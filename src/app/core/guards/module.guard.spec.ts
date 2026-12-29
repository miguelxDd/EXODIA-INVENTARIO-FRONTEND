import { TestBed } from '@angular/core/testing';
import { Route, Router, UrlSegment, UrlTree } from '@angular/router';
import { AUTH_MESSAGES } from '@core/constants';
import { SessionService } from '@core/services/session.service';
import { moduleGuard } from './module.guard';

describe('moduleGuard', () => {
  const redirect = new UrlTree();
  let session: { can: jasmine.Spy; deniedNotice: ReturnType<typeof signalStub>; accountOnly: () => boolean };

  function signalStub() {
    let value = '';
    const fn = (() => value) as { (): string; set(next: string): void };
    fn.set = next => { value = next; };
    return fn;
  }

  beforeEach(() => {
    session = { can: jasmine.createSpy('can'), deniedNotice: signalStub(), accountOnly: () => false };
    TestBed.configureTestingModule({
      providers: [
        { provide: SessionService, useValue: session },
        { provide: Router, useValue: { createUrlTree: jasmine.createSpy('createUrlTree').and.returnValue(redirect) } },
      ],
    });
  });

  const run = (module: Parameters<typeof moduleGuard>[0]) =>
    TestBed.runInInjectionContext(() => moduleGuard(module)({} as Route, [] as UrlSegment[]));

  it('allows a module present in the session', () => {
    session.can.and.returnValue(true);
    expect(run('inventario')).toBeTrue();
    expect(session.can).toHaveBeenCalledWith('inventario');
    expect(session.deniedNotice()).toBe('');
  });

  it('redirects to inicio and leaves a notice when the module is missing', () => {
    session.can.and.returnValue(false);
    expect(run('compras')).toBe(redirect);
    expect(TestBed.inject(Router).createUrlTree).toHaveBeenCalledWith(['/inicio']);
    expect(session.deniedNotice()).toBe(AUTH_MESSAGES.MODULE_DENIED);
  });
});
