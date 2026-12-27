import { HttpHeaders } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed, discardPeriodicTasks, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { InvitacionService } from '@core/services/invitacion.service';
import { SessionService } from '@core/services/session.service';
import { InvitacionPageComponent } from './invitacion-page.component';

const CODE = 'a'.repeat(42) + 'Z';
const PASSWORD = 'una frase bastante larga';

describe('InvitacionPageComponent', () => {
  let service: jasmine.SpyObj<InvitacionService>;
  let token: ReturnType<typeof signal<string | null>>;
  let companies: jasmine.Spy;

  function create(company: string | null = '7') {
    service = jasmine.createSpyObj<InvitacionService>('InvitacionService', ['register', 'accept']);
    service.register.and.returnValue(of({}));
    service.accept.and.returnValue(of(null));
    companies = jasmine.createSpy('companies').and.resolveTo([{ id: 7, codigo: 'ACME', nombre: 'Acme' }]);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: InvitacionService, useValue: service },
        { provide: SessionService, useValue: { sessionKey: token, username: () => 'ana', companies } },
        { provide: ActivatedRoute, useValue: {
          snapshot: { queryParamMap: convertToParamMap(company === null ? {} : { empresa: company }) },
        } },
      ],
    });
    const fixture = TestBed.createComponent(InvitacionPageComponent);
    fixture.autoDetectChanges();
    const component = fixture.componentInstance;
    const element = fixture.nativeElement as HTMLElement;
    return {
      fixture, component, element,
      text: () => element.textContent ?? '',
      fillNew: () => component.registerForm.setValue({ username: ' ana ', code: ` ${CODE} `, password: PASSWORD, confirm: PASSWORD }),
    };
  }

  function failure(status: number, codigo?: string, retryAfter?: string) {
    return throwError(() => ({
      status,
      error: codigo ? { codigo, detail: 'Vuelve a intentarlo en unos segundos' } : null,
      headers: new HttpHeaders(retryAfter ? { 'Retry-After': retryAfter } : {}),
    }));
  }

  beforeEach(() => (token = signal<string | null>(null)));

  it('should reject a link without a valid company', () => {
    for (const value of [null, 'abc', '0']) {
      TestBed.resetTestingModule();
      const page = create(value);
      expect(page.text()).toContain('está incompleto');
      expect(page.element.querySelector('form')).toBeNull();
    }
  });

  it('should never show the company id and should ask the right autocomplete values', () => {
    const page = create('987654');
    expect(page.text()).not.toContain('987654');
    expect(page.element.querySelector('#invite-code')!.getAttribute('autocomplete')).toBe('one-time-code');
    expect(page.element.querySelector('#invite-password')!.getAttribute('autocomplete')).toBe('new-password');
  });

  it('should register a new account with trimmed values and then offer to sign in', () => {
    const page = create();
    page.fillNew();
    page.component.register();
    expect(service.register).toHaveBeenCalledOnceWith({ empresaId: 7, usuario: 'ana', codigo: CODE, clave: PASSWORD });
    page.fixture.detectChanges();
    expect(page.text()).toContain('Tu cuenta está lista');
    expect(page.component.registerForm.controls.password.value).toBe('');
    expect(page.component.registerForm.controls.code.value).toBe('');
    expect(page.element.querySelector('a[href="/login"]')).not.toBeNull();
  });

  it('should not send an incomplete, short or mismatched registration', () => {
    const page = create();
    page.component.register();
    page.component.registerForm.setValue({ username: 'ana', code: 'corto', password: PASSWORD, confirm: PASSWORD });
    page.component.register();
    page.component.registerForm.setValue({ username: 'ana', code: CODE, password: 'corta', confirm: 'corta' });
    page.component.register();
    page.component.registerForm.setValue({ username: 'ana', code: CODE, password: PASSWORD, confirm: `${PASSWORD}x` });
    page.component.register();
    expect(service.register).not.toHaveBeenCalled();
    page.fixture.detectChanges();
    expect(page.text()).toContain('Las contraseñas no coinciden');
  });

  it('should measure the password while it is typed', () => {
    const page = create();
    const control = page.component.registerForm.controls.password;
    control.setValue('abc');
    expect(page.component.meter()).toEqual({ level: 'short', percent: 8, label: 'Faltan 12 caracteres' });
    control.setValue(PASSWORD);
    expect(page.component.meter().level).toBe('strong');
  });

  const registrationErrors: [number, string | undefined, string][] = [
    [403, 'ACC-002', 'El código no es válido o ya venció'],
    [409, 'ACC-009', 'Ese usuario ya tiene cuenta'],
    [400, 'ACC-005', 'Revisa los datos'],
    [503, 'ACC-006', 'no está disponible'],
    [0, undefined, 'no está disponible'],
    [500, 'ACC-500', 'No se pudo completar'],
    [429, 'ACC-011', 'en unos segundos'],
  ];
  for (const [status, codigo, message] of registrationErrors) {
    it(`should explain a ${status} ${codigo ?? ''} on registration and allow another try`, () => {
      const page = create();
      service.register.and.returnValue(failure(status, codigo));
      page.fillNew();
      page.component.register();
      page.fixture.detectChanges();
      expect(page.text()).toContain(message);
      expect(page.component.sending()).toBeFalse();
      expect(page.component.wait()).toBeNull();
    });
  }

  it('should hold the button while the attempt limit lasts', fakeAsync(() => {
    const page = create();
    service.register.and.returnValue(failure(429, 'ACC-012', '90'));
    page.fillNew();
    page.component.register();
    tick();
    page.fixture.detectChanges();
    expect(page.text()).toContain('Espera 2 minutos');
    page.component.register();
    expect(service.register).toHaveBeenCalledTimes(1);

    tick(91_000);
    page.fixture.detectChanges();
    expect(page.text()).not.toContain('Demasiados intentos');
    discardPeriodicTasks();
  }));

  it('should switch paths and mark the chosen one', async () => {
    const page = create();
    const [fresh, existing] = Array.from(page.element.querySelectorAll<HTMLButtonElement>('.modes button'));
    expect(fresh.textContent).toContain('Soy nuevo en el ERP');
    expect(existing.classList).toContain('p-button-outlined');
    existing.click();
    await page.fixture.whenStable();
    expect(existing.getAttribute('aria-pressed')).toBe('true');
    expect(existing.classList).not.toContain('p-button-outlined');
    expect(fresh.classList).toContain('p-button-outlined');
  });

  it('should send someone with an account to sign in and come back', () => {
    const page = create();
    page.component.choose('existing');
    page.fixture.detectChanges();
    const link = page.element.querySelector('a[href^="/login"]')!;
    expect(decodeURIComponent(link.getAttribute('href')!)).toBe('/login?volver=/invitacion?empresa=7');
    expect(page.element.querySelector('form')).toBeNull();
  });

  it('should accept with the session and name the joined company', fakeAsync(() => {
    token.set('jwt');
    const page = create();
    expect(page.text()).toContain('Entraste como ana');
    page.component.code.setValue(CODE);
    page.component.accept();
    flushMicrotasks();
    page.fixture.detectChanges();
    expect(service.accept).toHaveBeenCalledOnceWith({ empresaId: 7, codigo: CODE });
    expect(page.text()).toContain('Ya formas parte de ACME · Acme');
    expect(page.component.code.value).toBe('');
  }));

  it('should confirm the acceptance even if the company name cannot be read', fakeAsync(() => {
    token.set('jwt');
    const page = create();
    companies.and.rejectWith(new Error());
    page.component.code.setValue(CODE);
    page.component.accept();
    flushMicrotasks();
    page.fixture.detectChanges();
    expect(page.text()).toContain('Ya formas parte de la nueva empresa');
  }));

  const acceptanceErrors: [number, string][] = [
    [403, 'no es para la cuenta ana'],
    [409, 'ya pertenece'],
    [503, 'no está disponible'],
  ];
  for (const [status, message] of acceptanceErrors) {
    it(`should explain a ${status} on acceptance`, () => {
      token.set('jwt');
      const page = create();
      service.accept.and.returnValue(failure(status));
      page.component.code.setValue(CODE);
      page.component.accept();
      page.fixture.detectChanges();
      expect(page.text()).toContain(message);
    });
  }

  it('should keep the way back to the invitation when the session expired', () => {
    token.set('jwt');
    const page = create();
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    service.accept.and.returnValue(failure(401));
    page.component.code.setValue(CODE);
    page.component.accept();
    expect(navigate).toHaveBeenCalledOnceWith(['/login'], { queryParams: { volver: '/invitacion?empresa=7' }, replaceUrl: true });
  });
});
