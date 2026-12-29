import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { API } from '@core/constants/api.constants';
import { authInterceptor } from '@core/interceptors/auth.interceptor';
import { SessionService } from './session.service';

describe('SessionService permissions by action', () => {
  let session: SessionService;
  let requests: HttpTestingController;
  const token = 'a'.repeat(43);
  const stock = API.BASE_URL + API.STOCK;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigateByUrl']) },
      ],
    });
    session = TestBed.inject(SessionService);
    requests = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    session.expire(token);
    requests.verify();
  });

  function start(actions: string[]): void {
    (session as unknown as { current: { set(value: unknown): void } }).current.set({
      token, username: 'ana', companyId: 7, companyName: 'Demo', actions,
      permissionsVersion: 3, expiresAt: Date.now() + 60_000, branchId: null, scope: null,
    });
  }

  it('grants only the actions the session lists', () => {
    start(['accesos.usuario.consultar']);
    expect(session.can('accesos.usuario.consultar')).toBeTrue();
    expect(session.can('accesos.usuario.crear')).toBeFalse();
  });

  it('opens a menu option with any of its actions', () => {
    start(['accesos.usuario.consultar']);
    expect(session.canOpen({ requires: 'accesos.usuario.consultar' })).toBeTrue();
    expect(session.canOpen({ requires: ['accesos.auditoria.consultar', 'accesos.usuario.consultar'] })).toBeTrue();
    expect(session.canOpen({ requires: ['accesos.auditoria.consultar'] })).toBeFalse();
  });

  describe('when an API reports another version', () => {
    beforeEach(() => jasmine.clock().install());
    afterEach(() => jasmine.clock().uninstall());

    function answer(version: string, status = 200): void {
      TestBed.inject(HttpClient).get(stock).subscribe({ error: () => undefined });
      requests.expectOne(stock).flush({}, { status, statusText: 'x', headers: { 'X-Permisos-Version': version } });
    }

    async function elapse(): Promise<void> {
      jasmine.clock().tick(1000);
      await Promise.resolve();
      await Promise.resolve();
    }

    function reread(actions: string[], version: number): void {
      requests.expectOne(API.ACCESS + '/sesion').flush({ exito: true, datos: {
        usuarioId: '15', empresaId: 7, acciones: actions, permisosVersion: version,
        expiraEn: new Date(Date.now() + 60_000).toISOString(),
      } });
    }

    it('reads the session once for several responses and announces the change', async () => {
      start(['inventario.stock.consultar']);
      answer('4');
      answer('4', 403);
      await elapse();
      reread(['ventas.venta.consultar'], 4);
      await Promise.resolve();
      expect(session.can('ventas.venta.consultar')).toBeTrue();
      expect(session.can('inventario.stock.consultar')).toBeFalse();
      expect(session.permissionsRevision()).toBe(1);
      answer('4');
      await elapse();
      requests.expectNone(API.ACCESS + '/sesion');
    });

    it('stays quiet when the version is the known one', async () => {
      start(['inventario.stock.consultar']);
      answer('3');
      await elapse();
      requests.expectNone(API.ACCESS + '/sesion');
    });

    it('does not announce a new version that leaves the permissions as they were', async () => {
      start(['inventario.stock.consultar']);
      answer('5');
      await elapse();
      reread(['inventario.stock.consultar'], 5);
      await Promise.resolve();
      expect(session.permissionsRevision()).toBe(0);
    });
  });
});
