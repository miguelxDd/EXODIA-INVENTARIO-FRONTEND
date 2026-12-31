import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Route, Router, UrlSegment, UrlTree } from '@angular/router';
import { SessionService } from '@core/services/session.service';
import { permissionGuard } from './permission.guard';

describe('permissionGuard', () => {
  const redirect = new UrlTree();
  let granted: string[];
  let accountOnly: boolean;
  let signedIn: boolean;
  let destination: jasmine.Spy;
  let notice: ReturnType<typeof signal<string>>;

  beforeEach(() => {
    granted = [];
    accountOnly = false;
    signedIn = true;
    destination = jasmine.createSpy('createUrlTree').and.returnValue(redirect);
    notice = signal('');
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SessionService,
          useValue: { active: () => (signedIn ? {} : null), canAny: (...actions: string[]) => actions.some(a => granted.includes(a)), companyName: () => 'Demo', deniedNotice: notice, accountOnly: () => accountOnly },
        },
        { provide: Router, useValue: { createUrlTree: destination, getCurrentNavigation: () => ({ extractedUrl: '/ventas/ventas/nueva' }) } },
      ],
    });
  });

  const run = () => TestBed.runInInjectionContext(() =>
    permissionGuard('accesos.usuario.consultar', 'accesos.usuario.crear')({} as Route, [] as UrlSegment[]));

  it('should open the route with any of the actions', () => {
    granted = ['accesos.usuario.crear'];
    expect(run()).toBeTrue();
    expect(notice()).toBe('');
  });

  it('should send an account without permissions to its own pages without a notice', () => {
    accountOnly = true;
    expect(run()).toBe(redirect);
    expect(destination).toHaveBeenCalledWith(['/cuenta']);
    expect(notice()).toBe('');
  });

  it('should keep the requested address for after the sign-in', () => {
    signedIn = false;
    expect(run()).toBe(redirect);
    expect(destination).toHaveBeenCalledWith(['/login'], { queryParams: { volver: '/ventas/ventas/nueva' } });
    expect(notice()).toBe('');
  });

  it('should redirect naming the missing permission', () => {
    expect(run()).toBe(redirect);
    expect(notice()).toBe('Te falta el permiso «Consultar usuarios de la empresa». Pídeselo a un administrador de Demo.');
  });
});
