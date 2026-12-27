import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AppearanceService } from './appearance.service';
import { BrandingService } from './branding.service';

describe('BrandingService', () => {
  let service: BrandingService;
  let http: HttpTestingController;
  let appearance: jasmine.SpyObj<AppearanceService>;

  beforeEach(() => {
    appearance = jasmine.createSpyObj<AppearanceService>('AppearanceService', ['load']);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AppearanceService, useValue: appearance }],
    });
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

  it('should reload the interface appearance after saving the brand', () => {
    service.update({} as never).subscribe();
    expect(appearance.load).not.toHaveBeenCalled();
    http.expectOne(r => r.url.endsWith('/api/v1/configuracion/branding')).flush({ exito: true, datos: {} });
    expect(appearance.load).toHaveBeenCalledTimes(1);
  });

  it('should reload the interface appearance after uploading a logo', () => {
    service.uploadLogo('principal', new File(['x'], 'logo.png', { type: 'image/png' })).subscribe();
    http.expectOne(r => r.url.endsWith('/api/v1/configuracion/branding/logo')).flush({ exito: true, datos: {} });
    expect(appearance.load).toHaveBeenCalledTimes(1);
  });

  it('should request the logo as a blob', () => {
    service.logo('principal').subscribe();
    const req = http.expectOne(r => r.url.endsWith('/api/v1/configuracion/branding/logo'));
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob());
  });
});
