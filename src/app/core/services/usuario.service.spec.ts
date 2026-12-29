import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { UsuarioService } from './usuario.service';

describe('UsuarioService', () => {
  let service: UsuarioService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(UsuarioService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should list users with cursor and limit', () => {
    service.list(5, 50).subscribe();
    const req = http.expectOne(r => r.url.endsWith('/api/v1/accesos/usuarios'));
    expect(req.request.params.get('desde')).toBe('5');
    expect(req.request.params.get('limite')).toBe('50');
    req.flush({ exito: true, datos: [] });
  });

  it('should patch state with the active flag', () => {
    service.setActive(3, false).subscribe();
    const req = http.expectOne(r => r.url.endsWith('/api/v1/accesos/usuarios/3/estado'));
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ activo: false });
    req.flush({ exito: true, datos: {} });
  });

  it('should delete the sessions of a user', () => {
    service.closeSessions(3).subscribe();
    const req = http.expectOne(r => r.url.endsWith('/api/v1/accesos/usuarios/3/sesiones'));
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('should send the roles of an invitation only when some were chosen', () => {
    service.invite('ana', '', undefined, [3, 12]).subscribe();
    service.invite('beto', '', undefined, []).subscribe();
    const [withRoles, without] = http.match(r => r.url.endsWith('/api/v1/accesos/usuarios/invitaciones'));
    expect(withRoles.request.body).toEqual({ usuario: 'ana', roles: [3, 12] });
    expect(without.request.body).toEqual({ usuario: 'beto' });
    withRoles.flush({ exito: true, datos: {} });
    without.flush({ exito: true, datos: {} });
  });

  it('should send the email only when there is one', () => {
    service.invite('ana', 'ana@ejemplo.com').subscribe();
    service.invite('beto', '').subscribe();
    const [withEmail, without] = http.match(r => r.url.endsWith('/api/v1/accesos/usuarios/invitaciones'));
    expect(withEmail.request.body).toEqual({ usuario: 'ana', correo: 'ana@ejemplo.com' });
    expect(without.request.body).toEqual({ usuario: 'beto' });
    withEmail.flush({ exito: true, datos: {} });
    without.flush({ exito: true, datos: {} });
  });
});
