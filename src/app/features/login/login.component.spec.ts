import { signal } from '@angular/core';
import { TestBed, discardPeriodicTasks, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { SessionService } from '@core/services/session.service';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  it('should count down and keep the button disabled until the wait ends', fakeAsync(() => {
    const auth = { retryAt: signal(0), notice: signal(''), closing: signal(false), mfaPending: signal(false) };
    TestBed.configureTestingModule({
      providers: [
        { provide: SessionService, useValue: auth },
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigateByUrl']) },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      ],
    });
    const fixture = TestBed.createComponent(LoginComponent);
    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
    const button = () => (fixture.nativeElement as HTMLElement).querySelector('button')!;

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
});
