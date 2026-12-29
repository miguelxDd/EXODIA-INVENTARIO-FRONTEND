import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { API } from '@core/constants/api.constants';
import { SIGN_IN_UI } from '@core/constants/ui.constants';
import { authInterceptor } from '@core/interceptors/auth.interceptor';
import { RESTRICTED_PATH, SessionService } from './session.service';

describe('SessionService with two-step verification', () => {
  const token = 'a'.repeat(43);
  const challenge = 'd'.repeat(43);
  let auth: SessionService;
  let requests: HttpTestingController;
  let router: jasmine.SpyObj<Router>;

  beforeEach(() => {
    router = jasmine.createSpyObj('Router', ['navigateByUrl']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
        { provide: Router, useValue: router },
      ],
    });
    auth = TestBed.inject(SessionService);
    requests = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    auth.expire(token);
    requests.verify();
  });

  const settle = () => new Promise(resolve => setTimeout(resolve));

  async function answerSession(extra: object = {}): Promise<void> {
    await settle();
    requests.expectOne(API.ACCESS + '/sesion').flush({ exito: true, datos: {
      usuarioId: '15', empresaId: 7, acciones: ['inventario.stock.consultar'],
      expiraEn: new Date(Date.now() + 60_000).toISOString(), ...extra,
    } });
  }

  async function askForSecondFactor(): Promise<void> {
    const result = auth.login('ana', 'clave');
    requests.expectOne(API.ACCESS + '/login').flush({ exito: true, datos: { mfaRequerido: true, desafio: challenge } });
    expect(await result).toBeFalse();
  }

  function answerError(status: number, codigo: string): void {
    requests.expectOne(API.ACCESS + '/login/mfa').flush({ codigo }, { status, statusText: 'x' });
  }

  it('should open the session only after the second factor', async () => {
    await askForSecondFactor();
    expect(auth.mfaPending()).toBeTrue();
    expect(auth.active()).toBeNull();

    const result = auth.completeMfa({ codigo: '123456' });
    const request = requests.expectOne(API.ACCESS + '/login/mfa');
    expect(request.request.body).toEqual({ desafio: challenge, codigo: '123456' });
    expect(request.request.headers.has('Authorization')).toBeFalse();
    request.flush({ exito: true, datos: { token } });
    await answerSession();

    expect(await result).toBeTrue();
    expect(auth.mfaPending()).toBeFalse();
    expect(auth.username()).toBe('ana');
  });

  it('should keep the challenge after a wrong code and drop it once it is gone', async () => {
    await askForSecondFactor();
    let result = auth.completeMfa({ codigo: '000000' });
    answerError(401, 'ACC-053');
    expect(await result).toBeFalse();
    expect(auth.mfaPending()).toBeTrue();
    expect(auth.notice()).toBe(SIGN_IN_UI.MFA_WRONG);

    result = auth.completeMfa({ codigoRecuperacion: 'ABCDE-12345' });
    answerError(401, 'ACC-054');
    expect(await result).toBeFalse();
    expect(auth.mfaPending()).toBeFalse();
    expect(auth.notice()).toBe(SIGN_IN_UI.MFA_EXPIRED);
  });

  async function loginRestricted(): Promise<void> {
    const result = auth.login('ana', 'clave');
    requests.expectOne(API.ACCESS + '/login').flush({ exito: true, datos: { token } });
    await answerSession({ acciones: [], restriccion: 'MFA_PENDIENTE', mfa: { exigido: true, graciaHasta: null } });
    expect(await result).toBeTrue();
  }

  it('should accept a session restricted to two-step verification', async () => {
    await loginRestricted();
    expect(auth.restricted()).toBeTrue();
    expect(auth.can('inventario.stock.consultar')).toBeFalse();
  });

  it('should restrict the session when an API answers ACC-110', async () => {
    const result = auth.login('ana', 'clave');
    requests.expectOne(API.ACCESS + '/login').flush({ exito: true, datos: { token } });
    await answerSession();
    await result;

    const http = TestBed.inject(HttpClient);
    const call = firstValueFrom(http.get(API.BASE_URL + '/api/v1/stock')).catch(() => undefined);
    requests.expectOne(API.BASE_URL + '/api/v1/stock').flush({ codigo: 'ACC-110' }, { status: 403, statusText: 'x' });
    await call;

    expect(auth.restricted()).toBeTrue();
    expect(auth.active()).not.toBeNull();
    expect(router.navigateByUrl).toHaveBeenCalledWith(RESTRICTED_PATH, { replaceUrl: true });
  });

  it('should not end the session when a second factor is rejected', async () => {
    await loginRestricted();
    const http = TestBed.inject(HttpClient);
    const url = API.ACCESS + '/cuenta/mfa/confirmacion';
    const call = firstValueFrom(http.post(url, {})).catch(() => undefined);
    requests.expectOne(url).flush({ codigo: 'ACC-053' }, { status: 401, statusText: 'x' });
    await call;
    expect(auth.active()).not.toBeNull();
  });
});
