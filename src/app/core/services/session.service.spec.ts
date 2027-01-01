import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { API, AUTH_MESSAGES } from '@core/constants';
import { authGuard } from '@core/guards/auth.guard';
import { authInterceptor } from '@core/interceptors/auth.interceptor';
import { businessNow } from '@core/utils/business-date';
import { toIsoDay } from '@core/utils/iso-day';
import { SessionService } from './session.service';

describe('Inventory sessions', () => {
  const token = 'a'.repeat(43);
  const stock = API.BASE_URL + API.STOCK;
  let auth: SessionService;
  let http: HttpClient;
  let requests: HttpTestingController;
  let router: jasmine.SpyObj<Router>;

  beforeEach(() => {
    router = jasmine.createSpyObj('Router', ['navigateByUrl', 'createUrlTree']);
    router.createUrlTree.and.returnValue(new UrlTree());
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
        { provide: Router, useValue: router },
      ],
    });
    auth = TestBed.inject(SessionService);
    http = TestBed.inject(HttpClient);
    requests = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    auth.expire(token);
    requests.verify();
  });

  function guard(url = '/inventario') {
    return TestBed.runInInjectionContext(() => authGuard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot));
  }

  it('remembers the requested address across the sign-in, but not the home page', () => {
    guard('/inicio');
    expect(router.createUrlTree).toHaveBeenCalledWith(['/login']);

    guard('/e/UB-1?em=ACME');
    expect(router.createUrlTree).toHaveBeenCalledWith(['/login'], { queryParams: { volver: '/e/UB-1?em=ACME' } });
  });

  async function login(actions = ['inventario.stock.consultar'], zonaHoraria?: string): Promise<boolean> {
    const result = auth.login('usuario', 'prueba');
    const loginRequest = requests.expectOne(API.ACCESS + '/login');
    expect(loginRequest.request.headers.has('Authorization')).toBeFalse();
    expect(loginRequest.request.body).toEqual({ usuario: 'usuario', clave: 'prueba' });
    loginRequest.flush({ exito: true, datos: { token } });
    await new Promise(resolve => setTimeout(resolve));
    const session = requests.expectOne(API.ACCESS + '/sesion');
    expect(session.request.headers.get('Authorization')).toBe('Bearer ' + token);
    session.flush({ exito: true, datos: {
      usuarioId: '15', empresaId: 7, acciones: actions, zonaHoraria, expiraEn: new Date(Date.now() + 60000).toISOString(),
    } });
    await new Promise(resolve => setTimeout(resolve));
    return result;
  }

  it('blocks navigation until login and session validation succeed', async () => {
    expect(guard() instanceof UrlTree).toBeTrue();
    expect(router.createUrlTree).toHaveBeenCalledWith(['/login'], { queryParams: { volver: '/inventario' } });
    expect(await login()).toBeTrue();
    expect(guard()).toBeTrue();
    const response = firstValueFrom(http.get(stock));
    const req = requests.expectOne(stock);
    expect(req.request.headers.get('Authorization')).toBe('Bearer ' + token);
    expect(req.request.headers.get('X-Empresa-Id')).toBe('7');
    req.flush({});
    await response;
  });

  it('dates new documents with the day of the company of the session', async () => {
    await login(['inventario.stock.consultar'], 'Pacific/Kiritimati');
    const there = new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Kiritimati' }).format(new Date());
    expect(toIsoDay(businessNow())).toBe(there);

    auth.expire(token);
    expect(toIsoDay(businessNow())).toBe(toIsoDay(new Date()));
  });

  it('never sends the session to third parties or other paths', async () => {
    await login();
    for (const url of [API.BASE_URL + '.example/api/v1/stock', API.BASE_URL + '/api/v1/../../other',
                       'https://example.test/api/v1/stock', API.BASE_URL + '/image']) {
      const response = firstValueFrom(http.get(url));
      const req = requests.expectOne(url);
      expect(req.request.headers.keys()).toEqual([]);
      req.flush({});
      await response;
    }
  });

  it('keeps a session without any permission inside the account pages', async () => {
    expect(await login([])).toBeTrue();
    expect(auth.accountOnly()).toBeTrue();
    for (const url of ['/cuenta', '/cuenta/seguridad', '/cuenta/sesiones']) expect(guard(url)).withContext(url).toBeTrue();
    for (const url of ['/inicio', '/notificaciones', '/cuentas', '/e/UB-1']) {
      router.createUrlTree.calls.reset();
      expect(guard(url) instanceof UrlTree).withContext(url).toBeTrue();
      expect(router.createUrlTree).withContext(url).toHaveBeenCalledWith(['/cuenta']);
    }
  });

  it('opens the ERP when the session read again brings permissions', async () => {
    await login([]);
    const read = auth.refresh();
    requests.expectOne(API.ACCESS + '/sesion').flush({ exito: true, datos: { acciones: ['ventas.venta.consultar'] } });
    await read;
    expect(auth.accountOnly()).toBeFalse();
    expect(guard('/inicio')).toBeTrue();
  });

  it('treats the second signature exemption as absent unless the session says so', async () => {
    await login();
    expect(auth.sinSegundaFirma()).toBeFalse();

    const refreshed = auth.refresh();
    requests.expectOne(API.ACCESS + '/sesion').flush({ exito: true, datos: { acciones: [], sinSegundaFirma: true } });
    await refreshed;
    expect(auth.sinSegundaFirma()).toBeTrue();
  });

  it('keeps the actions the session brings', async () => {
    expect(await login(['facturacion.dte.listar'])).toBeTrue();
    expect(auth.active()?.actions).toEqual(['facturacion.dte.listar']);
  });

  it('rejects invalid credentials without a session request', async () => {
    const result = auth.login('usuario', 'prueba');
    requests.expectOne(API.ACCESS + '/login').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(await result).toBeFalse();
    expect(auth.notice()).toBe(AUTH_MESSAGES.INVALID);
    expect(auth.active()).toBeNull();
  });

  it('clears a revoked session and redirects on a protected 401', async () => {
    await login();
    const response = firstValueFrom(http.get(stock));
    requests.expectOne(stock).flush({}, { status: 401, statusText: 'Unauthorized' });
    await expectAsync(response).toBeRejected();
    expect(auth.active()).toBeNull();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/login', { replaceUrl: true });
  });

  it('keeps the current session during outages and ignores a previous token', async () => {
    await login();
    auth.expire('b'.repeat(43));
    const response = firstValueFrom(http.get(stock));
    requests.expectOne(stock).flush({}, { status: 503, statusText: 'Unavailable' });
    await expectAsync(response).toBeRejected();
    expect(guard()).toBeTrue();
  });

  it('never enables the guard for an expired session returned at login', async () => {
    const result = auth.login('usuario', 'prueba');
    requests.expectOne(API.ACCESS + '/login').flush({ exito: true, datos: { token } });
    await new Promise(resolve => setTimeout(resolve));
    requests.expectOne(API.ACCESS + '/sesion').flush({ exito: true, datos: {
      usuarioId: '15', empresaId: 7, acciones: ['inventario.stock.consultar'], expiraEn: '2000-01-01T00:00:00Z',
    } });
    await new Promise(resolve => setTimeout(resolve));
    requests.expectOne(API.ACCESS + '/logout').flush(null);
    expect(await result).toBeFalse();
    expect(guard() instanceof UrlTree).toBeTrue();
  });

  it('should name the company by its trade name, and by its legal name without one', async () => {
    await login();
    for (const [nombreComercial, expected] of [['Acme Store', 'Acme Store'], [null, 'Acme SA de CV'], ['  ', 'Acme SA de CV']]) {
      const reading = auth.switchCompany(7);
      requests.expectOne(API.ACCESS + '/sesion/empresa').flush({ exito: true, datos: { token } });
      await new Promise(resolve => setTimeout(resolve));
      requests.expectOne(API.ACCESS + '/sesion').flush({ exito: true, datos: {
        usuarioId: '15', empresaId: 7, acciones: [], nombreEmpresa: 'Acme SA de CV', nombreComercial,
        expiraEn: new Date(Date.now() + 60000).toISOString(),
      } });
      await reading;
      expect(auth.companyName()).toBe(expected!);
    }
  });

  it('should not sign out the previous session after a company switch: the server already closed it', async () => {
    await login();
    const next = 'b'.repeat(43);
    const result = auth.switchCompany(9);
    requests.expectOne(API.ACCESS + '/sesion/empresa').flush({ exito: true, datos: { token: next } });
    await new Promise(resolve => setTimeout(resolve));
    requests.expectOne(API.ACCESS + '/sesion').flush({ exito: true, datos: {
      usuarioId: '15', empresaId: 9, acciones: [], expiraEn: new Date(Date.now() + 60000).toISOString(),
    } });

    expect(await result).toBe('done');
    requests.expectNone(API.ACCESS + '/logout');
    expect(auth.companyId()).toBe(9);
    auth.expire(next);
  });

  it('revokes only the current token and leaves no inventory headers after logout', async () => {
    await login();
    const result = auth.logout();
    const logout = requests.expectOne(API.ACCESS + '/logout');
    expect(logout.request.method).toBe('POST');
    expect(logout.request.headers.get('Authorization')).toBe('Bearer ' + token);
    logout.flush(null, { status: 204, statusText: 'No Content' });
    await result;
    expect(auth.notice()).toBe('');
    expect(guard() instanceof UrlTree).toBeTrue();
    const response = firstValueFrom(http.get(stock));
    const req = requests.expectOne(stock);
    expect(req.request.headers.keys()).toEqual([]);
    req.flush({});
    await response;
  });

  it('clears the local session immediately and reports a failed logout', async () => {
    await login();
    const result = auth.logout();
    expect(auth.active()).toBeNull();
    const logout = requests.expectOne(API.ACCESS + '/logout');
    expect(logout.request.headers.get('Authorization')).toBe('Bearer ' + token);
    logout.flush({}, { status: 503, statusText: 'Unavailable' });
    await result;
    expect(auth.notice()).toBe(AUTH_MESSAGES.LOGOUT_OFFLINE);
  });

  it('should report the wait after too many attempts', async () => {
    const result = auth.login('usuario', 'prueba');
    requests.expectOne(API.ACCESS + '/login')
      .flush({ codigoError: 'ACC-012' }, { status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '150' } });

    expect(await result).toBeFalse();
    expect(auth.notice()).toBe(AUTH_MESSAGES.RATE_LIMITED(3));
    expect(auth.retryAt()).toBeGreaterThan(Date.now() + 140_000);
  });

  it('should ask to retry shortly, without blocking, when verification is saturated', async () => {
    const result = auth.login('usuario', 'prueba');
    requests.expectOne(API.ACCESS + '/login').flush({ codigo: 'ACC-011' },
      { status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '2' } });

    expect(await result).toBeFalse();
    expect(auth.notice()).toBe(AUTH_MESSAGES.BUSY);
    expect(auth.retryAt()).toBe(0);
  });

  it('should say the service is down on a 503 at login without touching the open session', async () => {
    await login();
    const result = auth.login('usuario', 'prueba', 9);
    requests.expectOne(API.ACCESS + '/login').flush({}, { status: 503, statusText: 'Unavailable' });

    expect(await result).toBeFalse();
    expect(auth.notice()).toBe(AUTH_MESSAGES.SERVICE_DOWN);
    expect(auth.active()?.token).toBe(token);
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('should keep the session after a 503 on any protected request', async () => {
    await login();
    const response = firstValueFrom(http.get(stock)).catch(error => error.status);
    requests.expectOne(stock).flush({}, { status: 503, statusText: 'Unavailable' });

    expect(await response).toBe(503);
    expect(auth.active()?.token).toBe(token);
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });
});
