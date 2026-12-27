import { signal } from '@angular/core';
import { TestBed, discardPeriodicTasks, fakeAsync, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import { SessionService } from '@core/services/session.service';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  it('should count down and keep the button disabled until the wait ends', fakeAsync(() => {
    const auth = { retryAt: signal(0), notice: signal(''), closing: signal(false) };
    TestBed.configureTestingModule({
      providers: [
        { provide: SessionService, useValue: auth },
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigateByUrl']) },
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
});
