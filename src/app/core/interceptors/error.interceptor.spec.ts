import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { API } from '@core/constants';
import { SupportNoticeService } from '@core/services/support-notice.service';
import { correlationInterceptor } from './correlation.interceptor';
import { errorInterceptor } from './error.interceptor';

describe('correlationInterceptor and errorInterceptor', () => {
  const url = API.BASE_URL + '/api/v1/stock';
  let http: HttpClient;
  let requests: HttpTestingController;
  let notices: SupportNoticeService;

  beforeEach(() => {
    spyOn(console, 'error');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([correlationInterceptor, errorInterceptor])), provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    requests = TestBed.inject(HttpTestingController);
    notices = TestBed.inject(SupportNoticeService);
  });

  afterEach(() => requests.verify());

  async function fail(status: number, body: object, headers: Record<string, string> = {}) {
    const response = firstValueFrom(http.get(url)).catch((error: unknown) => error as Record<string, unknown>);
    const request = requests.expectOne(url);
    const sent = request.request.headers.get('X-Correlation-Id')!;
    request.flush(body, { status, statusText: 'Error', headers });
    return { sent, error: await response as Record<string, unknown> };
  }

  it('should send a new correlation id with every API request only', () => {
    http.get(url).subscribe();
    http.get(url).subscribe();
    http.get('/assets/logo.svg').subscribe();

    const ids = requests.match(url).map(request => {
      request.flush({});
      return request.request.headers.get('X-Correlation-Id');
    });
    const asset = requests.expectOne('/assets/logo.svg');
    asset.flush({});

    expect(ids[0]).toMatch(/^[A-Za-z0-9._:-]{8,64}$/);
    expect(ids[1]).not.toBe(ids[0]);
    expect(asset.request.headers.has('X-Correlation-Id')).toBeFalse();
  });

  it('should report a server error with the correlation of the response', async () => {
    const { error } = await fail(500, { mensaje: 'Error interno del servidor' }, { 'X-Correlation-Id': 'server-id-0001' });

    expect(notices.failure()?.correlacion).toBe('server-id-0001');
    expect(error['userMessage']).toBe('Error interno del servidor');
  });

  it('should report a server error with the sent id when the answer carries none', async () => {
    const { sent } = await fail(502, {});

    expect(notices.failure()?.correlacion).toBe(sent);
  });

  it('should not report a client error', async () => {
    const { error } = await fail(409, { codigo: 'INV-008', detail: 'Versión antigua' });

    expect(notices.failure()).toBeNull();
    expect(error['codigoError']).toBe('INV-008');
    expect(error['userMessage']).toBe('Versión antigua');
  });

  it('should parse the body of a blob request', async () => {
    const response = firstValueFrom(http.get(url, { responseType: 'blob' }))
      .catch((error: unknown) => error as { userMessage: string; error: { datos: number } });
    requests.expectOne(url).flush(new Blob([JSON.stringify({ detail: 'Falta la columna Fecha.', datos: 1 })]),
      { status: 422, statusText: 'Unprocessable' });
    const error = await response as { userMessage: string; error: { datos: number } };

    expect(error.userMessage).toBe('Falta la columna Fecha.');
    expect(error.error.datos).toBe(1);
  });
});
