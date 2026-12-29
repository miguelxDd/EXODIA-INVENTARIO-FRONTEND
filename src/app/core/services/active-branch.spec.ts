import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { API } from '@core/constants';
import { authInterceptor } from '@core/interceptors/auth.interceptor';
import { readApiError } from '@core/utils/api-error';
import { SessionService } from './session.service';

describe('Active branch', () => {
  const token = 'b'.repeat(43);
  const stock = API.BASE_URL + API.STOCK;
  const scope = {
    sucursales: { modo: 'LISTA', ids: [2, 3] },
    bodegas: { modo: 'SUCURSALES', ids: [] },
    puntosVenta: { modo: 'SUCURSALES', ids: [] },
  };
  let auth: SessionService;
  let http: HttpClient;
  let requests: HttpTestingController;

  const info = (sucursalId?: number) => ({ exito: true, datos: {
    usuarioId: '15', empresaId: 7, acciones: ['inventario.stock.consultar'], alcance: scope,
    expiraEn: new Date(Date.now() + 60000).toISOString(), ...(sucursalId ? { sucursalId } : {}),
  } });
  const tick = () => new Promise(resolve => setTimeout(resolve));
  const reject = () => requests.expectOne(stock).flush({ codigo: 'ACC-109' }, { status: 403, statusText: 'Forbidden' });

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(),
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigateByUrl']) },
      ],
    });
    auth = TestBed.inject(SessionService);
    http = TestBed.inject(HttpClient);
    requests = TestBed.inject(HttpTestingController);
    const result = auth.login('usuario', 'prueba');
    requests.expectOne(API.ACCESS + '/login').flush({ exito: true, datos: { token } });
    await tick();
    requests.expectOne(API.ACCESS + '/sesion').flush(info(2));
    await result;
  });

  afterEach(() => {
    auth.expire(token);
    requests.verify();
  });

  it('sends the active branch with the business requests only', () => {
    http.get(stock).subscribe();
    http.get(API.ACCESS + '/usuarios').subscribe();
    expect(requests.expectOne(stock).request.headers.get('X-Sucursal-Id')).toBe('2');
    expect(requests.expectOne(API.ACCESS + '/usuarios').request.headers.has('X-Sucursal-Id')).toBeFalse();
  });

  it('stops sending the header after choosing every branch', async () => {
    const chosen = auth.selectBranch(null);
    const put = requests.expectOne(API.ACCESS + '/sesion/sucursal');
    expect(put.request.body).toEqual({ sucursalId: null });
    put.flush(info());
    await chosen;
    http.get(stock).subscribe();
    expect(requests.expectOne(stock).request.headers.has('X-Sucursal-Id')).toBeFalse();
  });

  it('reads the session again and repeats once after ACC-109', async () => {
    const response = firstValueFrom(http.get(stock));
    reject();
    requests.expectOne(API.ACCESS + '/sesion').flush(info(3));
    await tick();
    const repeated = requests.expectOne(stock);
    expect(repeated.request.headers.get('X-Sucursal-Id')).toBe('3');
    repeated.flush({});
    await response;
  });

  it('gives up when the repetition is rejected too', async () => {
    const response = firstValueFrom(http.get(stock)).catch((error: { status: number }) => error.status);
    reject();
    requests.expectOne(API.ACCESS + '/sesion').flush(info(3));
    await tick();
    reject();
    expect(await response).toBe(403);
  });

  it('reads an out-of-scope resource like one that does not exist', () => {
    const error = readApiError({ status: 404, error: { codigo: 'ACC-105', detail: 'Bodega 9 fuera del alcance' } });
    expect(error.mensaje).toBe('No disponible con tu alcance.');
    expect(error.mensajeServidor).toBe(error.mensaje);
  });
});
