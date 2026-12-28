import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { API } from '@core/constants';
import { SessionService } from './session.service';
import { UsuarioNombreService } from './usuario-nombre.service';

const URL = `${API.ACCESS}/usuarios/nombres`;
const nextTurn = () => new Promise<void>(resolve => queueMicrotask(resolve));

describe('UsuarioNombreService', () => {
  const sessionKey = signal<string | null>('a');
  let service: UsuarioNombreService;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionKey.set('a');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: SessionService, useValue: { sessionKey } }],
    });
    service = TestBed.inject(UsuarioNombreService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('asks once for every id of the turn and remembers the answer', async () => {
    service.ensure([2]);
    service.ensure([1, 2, 0, -3]);
    await nextTurn();
    const request = http.expectOne(URL);
    expect(request.request.body).toEqual({ ids: [2, 1] });
    request.flush({ exito: true, datos: [{ id: 2, nombre: 'vendedor' }] });

    expect(service.nameOf(2)).toBe('vendedor');
    expect(service.nameOf(1)).toBeNull();
    service.ensure([1, 2]);
    await nextTurn();
    http.expectNone(URL);
  });

  it('splits long lists in requests of 200', async () => {
    service.ensure(Array.from({ length: 401 }, (_, i) => i + 1));
    await nextTurn();
    const requests = http.match(URL);
    expect(requests.map(r => r.request.body.ids.length)).toEqual([200, 200, 1]);
    requests.forEach(r => r.flush({ exito: true, datos: [] }));
  });

  it('asks again after a failure', async () => {
    service.ensure([1]);
    await nextTurn();
    http.expectOne(URL).flush(null, { status: 503, statusText: 'Unavailable' });
    expect(service.nameOf(1)).toBeNull();

    service.ensure([1]);
    await nextTurn();
    http.expectOne(URL).flush({ exito: true, datos: [{ id: 1, nombre: 'admin' }] });
    expect(service.nameOf(1)).toBe('admin');
  });

  it('forgets the names when the session changes and ignores late answers', async () => {
    service.ensure([1]);
    await nextTurn();
    http.expectOne(URL).flush({ exito: true, datos: [{ id: 1, nombre: 'admin' }] });
    service.ensure([2]);
    await nextTurn();
    const late = http.expectOne(URL);

    sessionKey.set(null);
    TestBed.tick();
    late.flush({ exito: true, datos: [{ id: 2, nombre: 'ajeno' }] });

    expect(service.nameOf(1)).toBeUndefined();
    expect(service.nameOf(2)).toBeUndefined();
  });
});
