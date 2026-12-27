import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API } from '@core/constants';
import { InvitacionService } from './invitacion.service';

describe('InvitacionService', () => {
  let service: InvitacionService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(InvitacionService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should post the registration to Accesos without following redirects', () => {
    const body = { empresaId: 7, usuario: 'ana', codigo: 'c', clave: 'k' };
    service.register(body).subscribe();
    const req = http.expectOne(`${API.ACCESS}/registro`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(body);
    expect(req.request.redirect).toBe('error');
    req.flush({ exito: true, datos: { usuarioId: 1 } });
  });

  it('should post the acceptance', () => {
    service.accept({ empresaId: 7, codigo: 'c' }).subscribe();
    const req = http.expectOne(`${API.ACCESS}/invitaciones/aceptar`);
    expect(req.request.body).toEqual({ empresaId: 7, codigo: 'c' });
    req.flush(null);
  });
});
