import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { Subject, of, throwError } from 'rxjs';
import { USER_SECURITY_UI } from '@core/constants/cuentas.constants';
import { SessionService } from '@core/services/session.service';
import { UsuarioService } from '@core/services/usuario.service';
import { UserSecurityDialogComponent } from './user-security-dialog.component';

describe('UserSecurityDialogComponent', () => {
  const member = { usuarioId: 4, empresaId: 1, usuario: 'luis', activo: true, administrador: false, modulos: [] };
  let service: jasmine.SpyObj<UsuarioService>;

  beforeEach(() => {
    service = jasmine.createSpyObj<UsuarioService>('UsuarioService', ['sessions', 'closeSessions', 'resetLink']);
    service.sessions.and.returnValue(of([]));
    TestBed.configureTestingModule({
      imports: [NoopAnimationsModule],
      providers: [
        { provide: UsuarioService, useValue: service },
        { provide: SessionService, useValue: {
          username: signal('ana'), can: () => true, canAny: () => true, companyName: () => 'Demo',
        } },
      ],
    });
  });

  function open() {
    const fixture = TestBed.createComponent(UserSecurityDialogComponent);
    fixture.componentRef.setInput('user', member);
    fixture.detectChanges();
    return fixture;
  }

  it('should complete a relative reset link and forget it when closed', () => {
    service.resetLink.and.returnValue(of({ enlace: '/restablecer#t=abc', venceEn: '2030-01-01T10:00:00Z' }));
    const fixture = open();
    const component = fixture.componentInstance;
    component.generate();
    expect(component.link()?.enlace).toBe(new URL('restablecer#t=abc', document.baseURI).href);

    fixture.componentRef.setInput('user', null);
    fixture.detectChanges();
    expect(component.link()).toBeNull();
  });

  it('should drop a link that arrives for a member no longer shown', () => {
    const answer = new Subject<{ enlace: string; venceEn: string }>();
    service.resetLink.and.returnValue(answer);
    const fixture = open();
    fixture.componentInstance.generate();
    fixture.componentRef.setInput('user', { ...member, usuarioId: 9, usuario: 'eva' });
    fixture.detectChanges();
    answer.next({ enlace: 'http://x/restablecer#t=abc', venceEn: '2030-01-01T10:00:00Z' });
    expect(fixture.componentInstance.link()).toBeNull();
  });

  it('should explain when the account cannot be reset from this company', () => {
    service.resetLink.and.returnValue(throwError(() => ({ status: 403, error: { codigo: 'ACC-002' } })));
    const fixture = open();
    fixture.componentInstance.generate();
    expect(fixture.componentInstance.resetError()).toBe(USER_SECURITY_UI.RESET_DENIED);
  });
});
