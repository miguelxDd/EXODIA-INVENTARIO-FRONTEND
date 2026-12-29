import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { API } from '@core/constants/api.constants';
import { ACTIVATION_UI } from '@core/constants/cuentas.constants';
import { ActivarPageComponent } from './activar-page.component';

describe('ActivarPageComponent', () => {
  const token = 't'.repeat(43);
  const password = 'una frase bastante larga';
  const base = API.BASE_URL + '/api/v1/accesos/activaciones';
  let requests: HttpTestingController;

  function open(fragment: string | null) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { fragment: new BehaviorSubject(fragment) } },
      ],
    });
    requests = TestBed.inject(HttpTestingController);
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const fixture = TestBed.createComponent(ActivarPageComponent);
    fixture.autoDetectChanges();
    return { component: fixture.componentInstance, stable: () => fixture.whenStable(), text: () => (fixture.nativeElement as HTMLElement).textContent ?? '' };
  }

  const answer = (cuentaNueva: boolean) => requests.expectOne(`${base}/consulta`)
    .flush({ datos: { usuario: 'maria', empresa: 'Acme', cuentaNueva, venceEn: '2030-01-01T00:00:00Z' } });

  it('should ask a new account to choose and repeat a long password', async () => {
    const { component, stable, text } = open(`t=${token}`);
    answer(true);
    await stable();
    expect(text()).toContain('maria');
    expect(text()).toContain('Acme');

    component.form.patchValue({ password: 'corta', confirm: 'corta' });
    component.submit();
    requests.expectNone(`${base}/aceptar`);

    component.form.patchValue({ password, confirm: password });
    component.submit();
    const call = requests.expectOne(`${base}/aceptar`);
    expect(call.request.body).toEqual({ token, clave: password });
    call.flush(null);
    await stable();
    expect(text()).toContain(ACTIVATION_UI.DONE('maria'));
  });

  it('should ask an existing account only for its current password', async () => {
    const { component, stable, text } = open(`t=${token}`);
    answer(false);
    await stable();

    component.form.controls.password.setValue('clave actual');
    component.submit();
    requests.expectOne(`${base}/aceptar`).flush({ codigo: 'ACC-060' }, { status: 400, statusText: 'Bad Request' });
    await stable();
    expect(text()).toContain(ACTIVATION_UI.WRONG_PASSWORD);
    expect(component.form.controls.password.value).toBe('');
  });

  it('should reject a used link', async () => {
    const { stable, text } = open(`t=${token}`);
    requests.expectOne(`${base}/consulta`).flush({ codigo: 'ACC-052' }, { status: 400, statusText: 'Bad Request' });
    await stable();
    expect(text()).toContain(ACTIVATION_UI.LINK_INVALID);
  });

  it('should not call the server without a token', async () => {
    const { component } = open(null);
    expect(component.step()).toBe('invalid');
    requests.expectNone(`${base}/consulta`);
  });
});
