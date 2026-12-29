import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API } from '@core/constants/api.constants';
import { CuentaService } from './cuenta.service';

describe('CuentaService', () => {
  const base = API.BASE_URL + '/api/v1/accesos/cuenta';
  let service: CuentaService;
  let requests: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(CuentaService);
    requests = TestBed.inject(HttpTestingController);
  });

  afterEach(() => requests.verify());

  it('should accept the empty answers of the email verification', () => {
    let done = 0;
    service.requestEmailCode('a@b.co', 'clave').subscribe(() => done++);
    requests.expectOne(base + '/correo').flush(null, { status: 202, statusText: 'x' });
    service.verifyEmail('123456').subscribe(() => done++);
    requests.expectOne(base + '/correo/verificacion').flush(null, { status: 204, statusText: 'x' });
    expect(done).toBe(2);
  });

  it('should send the confirmation of the deactivation in the body, never in the address', () => {
    service.disableMfa('clave', '123456').subscribe();
    const request = requests.expectOne(base + '/mfa');
    expect(request.request.method).toBe('DELETE');
    expect(request.request.body).toEqual({ clave: 'clave', codigo: '123456' });
    request.flush(null, { status: 204, statusText: 'x' });
  });

  it('should say whether the current session is kept', () => {
    service.closeSessions(true).subscribe();
    requests.expectOne(base + '/sesiones?conservarActual=true').flush(null, { status: 204, statusText: 'x' });
  });
});
