import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ProductoCacheService } from './producto-cache.service';
import { SessionService } from './session.service';

describe('ProductoCacheService', () => {
  let http: HttpTestingController;
  let canCatalogo: boolean;

  beforeEach(() => {
    canCatalogo = true;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: SessionService, useValue: { canReadCatalog: () => canCatalogo, companyId: () => 1, contextKey: () => '1:' } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('should request each product once and expose sku and name', () => {
    const cache = TestBed.inject(ProductoCacheService);
    cache.ensure([1, 1, 2]);
    cache.ensure([1]);
    http.expectOne(r => r.url.endsWith('/api/v1/productos/1')).flush({ exito: true, datos: { id: 1, sku: 'A', nombre: 'Alfa' } });
    http.expectOne(r => r.url.endsWith('/api/v1/productos/2')).flush({ exito: true, datos: { id: 2, sku: 'B', nombre: 'Beta' } });
    expect(cache.entries().get(1)).toEqual({ sku: 'A', nombre: 'Alfa' });
    expect(cache.entries().get(2)).toEqual({ sku: 'B', nombre: 'Beta' });
  });

  it('should skip requests without catalog read access', () => {
    canCatalogo = false;
    TestBed.inject(ProductoCacheService).ensure([1]);
    http.expectNone(r => r.url.includes('/productos/'));
  });

  it('should cache unresolved ids on 403 and 404', () => {
    const cache = TestBed.inject(ProductoCacheService);
    cache.ensure([7, 8]);
    http.expectOne(r => r.url.endsWith('/productos/7')).flush({}, { status: 404, statusText: 'Not Found' });
    http.expectOne(r => r.url.endsWith('/productos/8')).flush({}, { status: 403, statusText: 'Forbidden' });
    expect(cache.entries().get(7)).toBeNull();
    expect(cache.entries().get(8)).toBeNull();
    cache.ensure([7, 8]);
    http.expectNone(r => r.url.includes('/productos/'));
  });

  it('should wait out a cooldown after a server failure before retrying', () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2026, 0, 1));
    try {
      const cache = TestBed.inject(ProductoCacheService);
      cache.ensure([8]);
      http.expectOne(r => r.url.endsWith('/productos/8')).flush({}, { status: 503, statusText: 'Unavailable' });
      cache.ensure([8]);
      http.expectNone(r => r.url.includes('/productos/'));
      jasmine.clock().tick(31_000);
      cache.ensure([8]);
      http.expectOne(r => r.url.endsWith('/productos/8')).flush({ exito: true, datos: { id: 8, sku: 'C', nombre: 'Gamma' } });
      expect(cache.entries().get(8)?.sku).toBe('C');
    } finally {
      jasmine.clock().uninstall();
    }
  });
});
