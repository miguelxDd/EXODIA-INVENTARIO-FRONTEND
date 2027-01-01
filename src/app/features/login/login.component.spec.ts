import { signal } from '@angular/core';
import { TestBed, discardPeriodicTasks, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { SessionService } from '@core/services/session.service';
import { TENANT_SUBDOMAIN } from '@core/services/tenant.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LOGIN_UI } from '@core/constants/tenant.constants';
import { LoginComponent, REMEMBERED_USER_KEY } from './login.component';

describe('LoginComponent', () => {
  it('should count down and keep the button disabled until the wait ends', fakeAsync(() => {
    const auth = { retryAt: signal(0), notice: signal(''), closing: signal(false), mfaPending: signal(false) };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: SessionService, useValue: auth },
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigateByUrl']) },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      ],
    });
    const fixture = TestBed.createComponent(LoginComponent);
    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
    const button = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[type="submit"]')!;

    auth.retryAt.set(Date.now() + 90_000);
    fixture.detectChanges();
    expect(text()).toContain('Espera 2 minutos');
    expect(text()).toContain('1:30');
    expect(button().disabled).toBeTrue();

    tick(31_000);
    fixture.detectChanges();
    expect(text()).toContain('Espera 1 minuto e');
    expect(text()).toContain('0:59');

    tick(60_000);
    fixture.detectChanges();
    expect(button().disabled).toBeFalse();
    expect(text()).not.toContain('Demasiados intentos');
    discardPeriodicTasks();
  }));

  it('should return to the requested internal page and ignore anything else', async () => {
    const router = jasmine.createSpyObj<Router>('Router', ['navigateByUrl']);
    const query: Record<string, string> = {};
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: SessionService, useValue: {
          retryAt: signal(0), notice: signal(''), closing: signal(false), mfaPending: signal(false), login: () => Promise.resolve(true),
        } },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { get queryParamMap() { return convertToParamMap(query); } } } },
      ],
    });
    const component = TestBed.createComponent(LoginComponent).componentInstance as unknown as {
      form: { setValue(value: { username: string; password: string }): void };
      submit(): Promise<void>;
    };
    for (const [volver, expected] of [['/e/UB-0001?em=ACME', '/e/UB-0001?em=ACME'], ['//evil.test', '/inicio']]) {
      query['volver'] = volver;
      component.form.setValue({ username: 'ana', password: 'secreta' });
      await component.submit();
      expect(router.navigateByUrl).toHaveBeenCalledWith(expected, { replaceUrl: true });
    }
  });

  const session = () => ({
    retryAt: signal(0), notice: signal(''), closing: signal(false), mfaPending: signal(false), deniedNotice: signal(''),
    username: signal('ana'), login: jasmine.createSpy('login').and.resolveTo(true),
    companies: () => Promise.resolve([
      { id: 1, subdominio: 'otra', actual: true }, { id: 2, subdominio: 'acme', accesible: true },
    ]),
    switchCompany: jasmine.createSpy('switchCompany').and.resolveTo('done'),
  });

  function atCompany(auth: ReturnType<typeof session>, answer: { status: number } | null = null) {
    const router = jasmine.createSpyObj<Router>('Router', ['navigateByUrl']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: TENANT_SUBDOMAIN, useValue: 'acme' },
        { provide: SessionService, useValue: auth },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      ],
    });
    const fixture = TestBed.createComponent(LoginComponent);
    const request = TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/publico/marca'));
    expect(request.request.params.get('subdominio')).toBe('acme');
    if (answer) request.flush({}, { status: answer.status, statusText: 'Error' });
    else request.flush({ exito: true, datos: { nombreComercial: 'Acme SA', logo: '/api/v1/configuracion/publico/marca/logo?subdominio=acme' } });
    fixture.detectChanges();
    const component = fixture.componentInstance as unknown as {
      form: { setValue(value: { username: string; password: string }): void };
      submit(): Promise<void>;
    };
    return { fixture, component, router, root: fixture.nativeElement as HTMLElement };
  }

  it('should show the brand of the company of the address and open that company after signing in', async () => {
    const auth = session();
    const { component, router, root } = atCompany(auth);
    expect(root.textContent).toContain('Acme SA');
    expect(root.querySelector('img')!.getAttribute('src')).toContain('subdominio=acme');

    component.form.setValue({ username: 'ana', password: 'secreta' });
    await component.submit();

    expect(auth.switchCompany).toHaveBeenCalledWith(2);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/inicio', { replaceUrl: true });
    expect(localStorage.getItem(REMEMBERED_USER_KEY)).toBeNull();
  });

  it('should fall back to the product brand for an unknown address', () => {
    const { root } = atCompany(session(), { status: 404 });

    expect(root.textContent).toContain('EXODIA');
    expect(root.textContent).toContain(LOGIN_UI.UNKNOWN_TENANT('acme'));
  });
});
