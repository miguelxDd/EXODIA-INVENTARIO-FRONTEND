import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { API } from '@core/constants';
import { SessionService } from '@core/services/session.service';
import { authInterceptor } from './auth.interceptor';

describe('authInterceptor', () => {
  const token = 'a'.repeat(43);
  let http: HttpClient;
  let requests: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigateByUrl']) },
      ],
    });
    http = TestBed.inject(HttpClient);
    requests = TestBed.inject(HttpTestingController);
  });

  afterEach(() => requests.verify());

  function startSession(): void {
    (TestBed.inject(SessionService) as unknown as { current: { set(value: unknown): void } }).current.set({
      token, username: 'ana', companyId: 7, companyName: 'Demo',
      actions: ['inventario.stock.consultar'], expiresAt: Date.now() + 60_000,
    });
  }

  async function send(url: string, method: 'GET' | 'POST' = 'GET') {
    const response = firstValueFrom(method === 'GET' ? http.get(url) : http.post(url, {}));
    const req = requests.expectOne(url);
    return { req, done: async () => { req.flush({}); await response; } };
  }

  it('adds the Bearer and the company of the session to service APIs', async () => {
    startSession();
    const { req, done } = await send(API.BASE_URL + '/api/v1/stock');
    expect(req.request.headers.get('Authorization')).toBe('Bearer ' + token);
    expect(req.request.headers.get('X-Empresa-Id')).toBe('7');
    await done();
  });

  it('sends the Bearer but no company to Accesos', async () => {
    startSession();
    const { req, done } = await send(API.ACCESS + '/sesion');
    expect(req.request.headers.get('Authorization')).toBe('Bearer ' + token);
    expect(req.request.headers.has('X-Empresa-Id')).toBeFalse();
    await done();
  });

  it('keeps public Accesos endpoints free of credentials', async () => {
    startSession();
    for (const path of ['/login', '/registro']) {
      const { req, done } = await send(API.ACCESS + path, 'POST');
      expect(req.request.headers.has('Authorization')).toBeFalse();
      expect(req.request.headers.has('X-Empresa-Id')).toBeFalse();
      await done();
    }
  });

  it('signs the acceptance of an invitation with the session and no company header', async () => {
    startSession();
    const { req, done } = await send(API.ACCESS + '/invitaciones/aceptar', 'POST');
    expect(req.request.headers.get('Authorization')).toBe('Bearer ' + token);
    expect(req.request.headers.has('X-Empresa-Id')).toBeFalse();
    await done();
  });

  it('sends nothing without an active session', async () => {
    const { req, done } = await send(API.BASE_URL + '/api/v1/stock');
    expect(req.request.headers.keys()).toEqual([]);
    await done();
  });

  it('does not override an Authorization header already set by the caller', async () => {
    startSession();
    const url = API.BASE_URL + '/api/v1/stock';
    const response = firstValueFrom(http.get(url, { headers: { Authorization: 'Bearer other' } }));
    const req = requests.expectOne(url);
    expect(req.request.headers.get('Authorization')).toBe('Bearer other');
    expect(req.request.headers.has('X-Empresa-Id')).toBeFalse();
    req.flush({});
    await response;
  });
});
