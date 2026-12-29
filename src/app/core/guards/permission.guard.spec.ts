import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Route, Router, UrlSegment, UrlTree } from '@angular/router';
import { SessionService } from '@core/services/session.service';
import { permissionGuard } from './permission.guard';

describe('permissionGuard', () => {
  const redirect = new UrlTree();
  let granted: string[];
  let notice: ReturnType<typeof signal<string>>;

  beforeEach(() => {
    granted = [];
    notice = signal('');
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SessionService,
          useValue: { can: (permission: string) => granted.includes(permission), companyName: () => 'Demo', deniedNotice: notice },
        },
        { provide: Router, useValue: { createUrlTree: () => redirect } },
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

  it('should redirect naming the missing permission', () => {
    expect(run()).toBe(redirect);
    expect(notice()).toBe('Te falta el permiso «Consultar usuarios de la empresa». Pídeselo a un administrador de Demo.');
  });
});
