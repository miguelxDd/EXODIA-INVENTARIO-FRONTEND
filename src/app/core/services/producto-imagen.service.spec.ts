import { HttpEventType, HttpXhrBackend, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ProductoImagenService, SubidaImagen } from './producto-imagen.service';
import { SessionService } from './session.service';

describe('ProductoImagenService', () => {
  let http: HttpTestingController;
  const image = { miniatura: '/m', mediana: '/d', grande: '/g', ancho: 10, alto: 10, bytes: 3 };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: HttpXhrBackend, useExisting: HttpTestingController },
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigateByUrl']) },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('should send the file as multipart and report progress and result', () => {
    const events: SubidaImagen[] = [];
    TestBed.inject(ProductoImagenService).subir(5, new Blob(['abc'], { type: 'image/png' }), 'a.png')
      .subscribe(e => events.push(e));

    const req = http.expectOne(r => r.method === 'PUT' && r.url.endsWith('/api/v1/productos/5/imagen'));
    expect((req.request.body as FormData).has('archivo')).toBeTrue();
    expect(req.request.reportProgress).toBeTrue();
    req.event({ type: HttpEventType.UploadProgress, loaded: 1, total: 4 });
    req.flush({ exito: true, datos: image });

    expect(events).toEqual([{ progreso: 25 }, { progreso: 100, imagen: image }]);
  });

  it('should keep the session headers and report the error status', () => {
    (TestBed.inject(SessionService) as unknown as { current: { set(value: unknown): void } }).current.set({
      token: 'a'.repeat(43), username: 'ana', companyId: 7, companyName: 'Demo',
      actions: ['catalogo.producto.editar'], expiresAt: Date.now() + 60_000,
    });
    let status = 0;
    TestBed.inject(ProductoImagenService).subir(5, new Blob(['abc']), 'a.png')
      .subscribe({ error: (e: { status: number }) => status = e.status });

    const req = http.expectOne(r => r.url.endsWith('/imagen'));
    expect(req.request.headers.get('X-Empresa-Id')).toBe('7');
    expect(req.request.headers.has('Authorization')).toBeTrue();
    req.flush(null, { status: 415, statusText: 'Unsupported' });
    expect(status).toBe(415);
  });
});
