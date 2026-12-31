import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API } from '@core/constants';
import { CategoriaService } from './categoria.service';

describe('CategoriaService', () => {
  let service: CategoriaService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(CategoriaService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('creates with an idempotency key and updates with the version', () => {
    service.crear({ codigo: 'FER', nombre: 'Ferretería' }, 'clave-1').subscribe();
    const created = http.expectOne(request => request.url.endsWith(API.CATEGORIAS));
    expect(created.request.headers.get('Idempotency-Key')).toBe('clave-1');
    created.flush({ success: true, data: {} });

    service.actualizar(4, 2, { codigo: 'FER', nombre: 'Ferretería', padreId: 1 }).subscribe();
    const updated = http.expectOne(request => request.url.endsWith(`${API.CATEGORIAS}/4`));
    expect(updated.request.params.get('version')).toBe('2');
    updated.flush({ success: true, data: {} });
  });
});
