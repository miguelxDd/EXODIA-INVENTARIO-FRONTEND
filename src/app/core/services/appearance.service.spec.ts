import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { palette, useTheme } from '@primeuix/themes';
import { APPEARANCE_DEFAULTS } from '@core/constants';
import type { AparienciaResponse } from '@core/models';
import { AppearanceService } from './appearance.service';
import { SessionService } from './session.service';
import { ThemeService } from './theme.service';

const URL_SUFFIX = '/api/v1/configuracion/apariencia';
const BRAND: AparienciaResponse = {
  ...APPEARANCE_DEFAULTS,
  usarColoresMarca: true,
  colorPrimarioEfectivo: '#0d9488',
  colorSecundarioEfectivo: '#f59e0b',
  modoColor: 'OSCURO',
  densidad: 'COMPACTA',
  navegacion: 'SUPERIOR',
  version: 3,
};

describe('AppearanceService', () => {
  const companyId = signal<number | undefined>(undefined);
  let service: AppearanceService;
  let http: HttpTestingController;
  const root = () => document.documentElement;

  // Patching the preset without PrimeNG leaves a global theme without options, which breaks later specs.
  afterAll(() => useTheme({ preset: {} }));

  beforeEach(() => {
    localStorage.clear();
    companyId.set(undefined);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SessionService, useValue: { companyId, restricted: () => false } },
      ],
    });
    service = TestBed.inject(AppearanceService);
    http = TestBed.inject(HttpTestingController);
    TestBed.tick();
  });

  afterEach(() => {
    service.reset();
    root().removeAttribute('style');
    root().classList.remove('app-dark');
  });

  const login = (settings: AparienciaResponse | null, status = 200) => {
    companyId.set(1);
    TestBed.tick();
    const req = http.expectOne(r => r.url.endsWith(URL_SUFFIX));
    if (settings) req.flush({ exito: true, datos: settings });
    else req.flush({ mensaje: 'x' }, { status, statusText: 'err' });
  };

  it('should apply the generated palette and secondary color of the company', () => {
    login(BRAND);

    expect(root().style.getPropertyValue('--brand-primary')).toBe(palette('#0d9488')['500']!);
    expect(root().style.getPropertyValue('--brand-secondary')).toBe('#f59e0b');
    expect(root().dataset['density']).toBe('compacta');
    expect(service.navigation()).toBe('SUPERIOR');
  });

  it('should use the company color mode until the user chooses another', () => {
    const theme = TestBed.inject(ThemeService);
    login(BRAND);
    TestBed.tick();
    expect(theme.isDark()).toBeTrue();

    theme.setMode('light');
    expect(theme.isDark()).toBeFalse();
  });

  it('should keep the defaults when the API answers 404', () => {
    login(null, 404);

    expect(service.settings()).toBe(APPEARANCE_DEFAULTS);
    expect(service.navigation()).toBe('LATERAL');
  });

  it('should keep the defaults when the service is unavailable', () => {
    login(null, 503);

    expect(service.settings()).toBe(APPEARANCE_DEFAULTS);
  });

  it('should restore the defaults when the session ends', () => {
    login(BRAND);
    companyId.set(undefined);
    TestBed.tick();

    expect(service.settings()).toBe(APPEARANCE_DEFAULTS);
    expect(root().style.getPropertyValue('--brand-primary')).toBe('#6366f1');
    expect(root().style.getPropertyValue('--brand-secondary')).toBe('');
  });

  it('should reload the appearance when the company changes', () => {
    login(BRAND);
    companyId.set(2);
    TestBed.tick();

    const req = http.expectOne(r => r.url.endsWith(URL_SUFFIX));
    req.flush({ exito: true, datos: { ...BRAND, navegacion: 'LATERAL' } });
    expect(service.navigation()).toBe('LATERAL');
  });

  it('should load the logo as a blob url and revoke it on reset', () => {
    const revoke = spyOn(URL, 'revokeObjectURL');
    login({ ...BRAND, tieneLogo: true });
    const request = http.expectOne(r => r.url.endsWith(`${URL_SUFFIX}/logo`));
    expect(request.request.cache).toBe('no-cache');
    request.flush(new Blob(['x'], { type: 'image/png' }));
    const url = service.logoUrl();
    expect(url).toMatch(/^blob:/);

    companyId.set(undefined);
    TestBed.tick();

    expect(revoke).toHaveBeenCalledWith(url!);
    expect(service.logoUrl()).toBeNull();
  });

  it('should preview unsaved settings and restore the saved ones', () => {
    login(BRAND);
    service.preview({ ...BRAND, navegacion: 'LATERAL', colorPrimarioEfectivo: '#0f766e' });
    expect(service.navigation()).toBe('LATERAL');
    expect(root().style.getPropertyValue('--brand-primary')).toBe(palette('#0f766e')['500']!);

    service.restore();
    expect(service.navigation()).toBe('SUPERIOR');
    expect(root().style.getPropertyValue('--brand-primary')).toBe(palette('#0d9488')['500']!);
  });

  it('should confirm the response as the saved appearance after a save', () => {
    login(BRAND);
    const request = { ...BRAND, version: 3 };
    service.save(request).subscribe();
    http.expectOne(r => r.method === 'PUT' && r.url.endsWith(URL_SUFFIX))
      .flush({ exito: true, datos: { ...BRAND, navegacion: 'LATERAL', version: 4 } });
    service.preview({ ...BRAND, navegacion: 'SUPERIOR' });
    service.restore();

    expect(service.navigation()).toBe('LATERAL');
  });
});
