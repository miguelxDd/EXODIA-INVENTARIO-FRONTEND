import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { API } from '@core/constants/api.constants';
import { RECOVERY_UI } from '@core/constants/cuentas.constants';
import { RestablecerPageComponent } from './restablecer-page.component';

describe('RestablecerPageComponent', () => {
  const token = 't'.repeat(43);
  const password = 'una frase bastante larga';
  const url = API.BASE_URL + '/api/v1/accesos/recuperacion/confirmacion';
  let requests: HttpTestingController;
  let navigate: jasmine.Spy;

  function open(fragment: string | null) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { fragment: new BehaviorSubject(fragment) } },
      ],
    });
    requests = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const fixture = TestBed.createComponent(RestablecerPageComponent);
    fixture.autoDetectChanges();
    return { component: fixture.componentInstance, stable: () => fixture.whenStable(), text: () => (fixture.nativeElement as HTMLElement).textContent ?? '' };
  }

  function fill(component: RestablecerPageComponent): void {
    component.form.patchValue({ next: password, confirm: password });
  }

  it('should take the token out of the address bar at once', () => {
    const { component } = open(`t=${token}`);
    expect(component.step()).toBe('form');
    // No fragment in the commands: the current entry is replaced without it.
    expect(navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ replaceUrl: true }));
    expect(navigate.calls.mostRecent().args[1].fragment).toBeUndefined();
  });

  it('should offer a new link without a usable token', () => {
    const { component, text } = open(null);
    expect(component.step()).toBe('invalid');
    expect(text()).toContain(RECOVERY_UI.REQUEST_NEW_LINK);
  });

  it('should ask for the second factor when the server requires it', async () => {
    const { component, text, stable } = open(`t=${token}`);
    fill(component);
    component.submit();
    const first = requests.expectOne(url);
    expect(first.request.body).toEqual({ token, nueva: password });
    first.flush({ codigo: 'ACC-053' }, { status: 401, statusText: 'x' });
    expect(component.needsCode()).toBeTrue();
    expect(component.error()).toBe('');

    component.form.controls.code.setValue('123456');
    component.submit();
    const second = requests.expectOne(url);
    expect(second.request.body).toEqual({ token, nueva: password, codigoMfa: '123456' });
    second.flush(null, { status: 204, statusText: 'x' });
    expect(component.step()).toBe('done');
    await stable();
    expect(text()).toContain(RECOVERY_UI.RESET_DONE);
  });

  it('should explain a used or expired link', async () => {
    const { component, text, stable } = open(`t=${token}`);
    fill(component);
    component.submit();
    requests.expectOne(url).flush({ codigo: 'ACC-052' }, { status: 400, statusText: 'x' });
    expect(component.step()).toBe('invalid');
    await stable();
    expect(text()).toContain(RECOVERY_UI.LINK_INVALID);
  });
});
