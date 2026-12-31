import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ACCOUNT_UI } from '@core/constants/cuentas.constants';
import type { CuentaResponse } from '@core/models/cuenta.model';
import { CuentaService } from '@core/services/cuenta.service';
import { PerfilPageComponent } from './perfil-page.component';

describe('PerfilPageComponent', () => {
  function text(account: Partial<CuentaResponse>): string {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: CuentaService, useValue: { account: () => of({ usuario: 'ana', ...account }) } }],
    });
    const fixture = TestBed.createComponent(PerfilPageComponent);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('should say there is no email only when none is waiting either', () => {
    expect(text({})).toContain(ACCOUNT_UI.EMAIL_NONE);
  });

  it('should show only the pending email while it waits for its code', () => {
    const shown = text({ correoPendiente: 'ana@example.test' });

    expect(shown).toContain(ACCOUNT_UI.EMAIL_PENDING('ana@example.test'));
    expect(shown).not.toContain(ACCOUNT_UI.EMAIL_NONE);
  });

  it('should show the verified email', () => {
    const shown = text({ correo: 'ana@example.test', correoVerificado: true });

    expect(shown).toContain(ACCOUNT_UI.EMAIL_VERIFIED);
    expect(shown).not.toContain(ACCOUNT_UI.EMAIL_NONE);
  });
});
