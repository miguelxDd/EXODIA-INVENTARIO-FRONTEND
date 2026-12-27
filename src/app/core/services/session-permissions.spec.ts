import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { SessionService } from './session.service';

describe('SessionService permissions', () => {
  let session: SessionService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigateByUrl']) },
      ],
    });
    session = TestBed.inject(SessionService);
  });

  function start(modules: string[], admin = false): void {
    (session as unknown as { current: { set(value: unknown): void } }).current.set({
      token: 'a'.repeat(43), username: 'ana', companyId: 7, companyName: 'Demo', admin,
      modules, expiresAt: Date.now() + 60_000,
    });
  }

  it('denies everything without a session', () => {
    expect(session.can('inventario')).toBeFalse();
    expect(session.isAdmin()).toBeFalse();
    expect(session.canReadCatalog()).toBeFalse();
  });

  it('grants only the modules of the session', () => {
    start(['inventario']);
    expect(session.can('inventario')).toBeTrue();
    expect(session.can('compras')).toBeFalse();
    expect(session.can('administracion')).toBeFalse();
  });

  it('ties administracion to the administrator flag, not to modules', () => {
    start([], true);
    expect(session.isAdmin()).toBeTrue();
    expect(session.can('administracion')).toBeTrue();
    expect(session.can('inventario')).toBeFalse();
  });

  it('allows reading the catalog from any operating module', () => {
    for (const module of ['catalogo', 'inventario', 'compras', 'facturacion']) {
      start([module]);
      expect(session.canReadCatalog()).withContext(module).toBeTrue();
    }
  });

  it('does not allow reading the catalog with configuration alone or as bare administrator', () => {
    start(['configuracion']);
    expect(session.canReadCatalog()).toBeFalse();
    start([], true);
    expect(session.canReadCatalog()).toBeFalse();
  });

  it('shows administrator-only options only to administrators with the module', () => {
    const item = { module: 'reportes' as const, adminOnly: true };

    start(['reportes']);
    expect(session.canOpen(item)).toBeFalse();
    start(['reportes'], true);
    expect(session.canOpen(item)).toBeTrue();
    start([], true);
    expect(session.canOpen(item)).toBeFalse();
  });
});
