import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router, RouterStateSnapshot, TitleStrategy, provideRouter } from '@angular/router';
import { AppearanceService } from './appearance.service';
import { BrowserIdentityService } from './browser-identity.service';
import { ErpTitleStrategy } from './erp-title.strategy';
import { SessionService } from './session.service';
import { TENANT_SUBDOMAIN } from './tenant.service';

describe('BrowserIdentityService', () => {
  const companyId = signal<number | undefined>(undefined);
  const companyName = signal('');
  const logoUrl = signal<string | null>(null);
  const icon = () => document.head.querySelector('link[rel="icon"]')!.getAttribute('href')!;
  const theme = () => document.head.querySelector('meta[name="theme-color"]')!.getAttribute('content');
  let originalTitle: string;

  beforeAll(() => originalTitle = document.title);
  afterAll(() => document.title = originalTitle);

  function create(subdomain: string | null = null) {
    companyId.set(undefined);
    companyName.set('');
    logoUrl.set(null);
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(),
      { provide: TENANT_SUBDOMAIN, useValue: subdomain },
      { provide: SessionService, useValue: { companyId, companyName, restricted: signal(false) } },
      { provide: AppearanceService, useValue: { logoUrl, settings: signal({ colorPrimarioEfectivo: '#0f766e' }) } },
    ] });
    const identity = TestBed.inject(BrowserIdentityService);
    TestBed.tick();
    return { identity, requests: TestBed.inject(HttpTestingController) };
  }

  // The router creates the title strategy while it is being built: it must not need the session.
  it('should let the router start with the real session', () => {
    TestBed.configureTestingModule({ providers: [
      provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
      { provide: TitleStrategy, useExisting: ErpTitleStrategy },
    ] });

    expect(() => TestBed.inject(Router)).not.toThrow();
  });

  it('should compose the tab title with the company name in place of the product', () => {
    const { identity } = create();
    const strategy = TestBed.inject(ErpTitleStrategy);
    spyOn(strategy, 'buildTitle').and.returnValue('Marca | Exodia');

    strategy.updateTitle({} as RouterStateSnapshot);
    TestBed.tick();
    expect(TestBed.inject(Title).getTitle()).toBe('Marca · EXODIA');

    companyName.set('Acme');
    TestBed.tick();
    expect(identity.name()).toBe('Acme');
    expect(TestBed.inject(Title).getTitle()).toBe('Marca · Acme');
  });

  it('should use the icon of the company while signed in and go back to the product one', () => {
    const { requests } = create();
    expect(icon()).toBe('favicon.ico');

    companyId.set(7);
    logoUrl.set('blob:logo');
    TestBed.tick();
    const pending = requests.match(request => request.url.endsWith('/apariencia/icono'));
    expect(pending.map(request => request.request.params.get('tamano'))).toEqual(['32', '180']);
    pending.forEach(request => request.flush(new Blob(['x'], { type: 'image/png' })));

    expect(icon()).toMatch(/^blob:/);
    expect(theme()).toBe('#0f766e');

    companyId.set(undefined);
    TestBed.tick();
    expect(icon()).toBe('favicon.ico');
    expect(theme()).toBe('#4f46e5');
  });

  it('should show the public brand of the address before signing in', () => {
    const { requests } = create('acme');
    requests.expectOne(request => request.url.endsWith('/publico/marca')).flush({ exito: true, datos: {
      nombreComercial: 'Acme SA', colorPrimario: '#b91c1c',
      icono: '/api/v1/configuracion/publico/marca/icono?subdominio=acme',
    } });
    TestBed.tick();

    expect(icon()).toContain('/publico/marca/icono?subdominio=acme&tamano=32');
    expect(theme()).toBe('#b91c1c');
  });
});
