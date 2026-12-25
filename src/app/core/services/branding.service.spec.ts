import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BrandingService } from './branding.service';

describe('BrandingService', () => {
  let service: BrandingService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(BrandingService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should upload the logo as multipart with the archivo field and tipo param', () => {
    const file = new File(['x'], 'logo.png', { type: 'image/png' });
    service.uploadLogo('reducido', file).subscribe();
    const req = http.expectOne(r => r.url.endsWith('/api/v1/configuracion/branding/logo'));
    expect(req.request.params.get('tipo')).toBe('reducido');
    expect((req.request.body as FormData).get('archivo')).toBeTruthy();
    req.flush({ exito: true, datos: {} });
  });

  it('should request the logo as a blob', () => {
    service.logo('principal').subscribe();
    const req = http.expectOne(r => r.url.endsWith('/api/v1/configuracion/branding/logo'));
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob());
  });
});
