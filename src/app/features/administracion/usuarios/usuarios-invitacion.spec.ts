import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { SessionService, UsuarioService } from '@core/services';
import { UsuariosPageComponent } from './usuarios-page.component';

describe('UsuariosPageComponent invitations', () => {
  let service: jasmine.SpyObj<UsuarioService>;

  function create() {
    service = jasmine.createSpyObj<UsuarioService>('UsuarioService', ['list', 'grantableModules', 'invite']);
    service.list.and.returnValue(of([]));
    service.grantableModules.and.returnValue(of([]));
    service.invite.and.returnValue(of({ empresaId: 7, codigo: 'secreto', expiraEn: '2026-12-27T10:00:00Z' }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: UsuarioService, useValue: service },
        { provide: SessionService, useValue: { username: () => 'admin' } },
      ],
    });
    const fixture = TestBed.createComponent(UsuariosPageComponent);
    fixture.autoDetectChanges();
    const component = fixture.componentInstance;
    component.openInvite();
    component.inviteUser.setValue('ana');
    return Object.assign(component, { render: () => fixture.whenStable() });
  }

  it('should report where the invitation went without keeping the code', async () => {
    const component = create();
    component.inviteEmail.setValue(' ana@ejemplo.com ');
    component.invite();
    expect(service.invite).toHaveBeenCalledOnceWith('ana', 'ana@ejemplo.com');
    expect(component.sentTo()).toBe('ana@ejemplo.com');
    expect(component.invitation()).toBeNull();
    await component.render();
    expect(document.body.textContent).toContain('Se envió la invitación a ana@ejemplo.com.');
    expect(document.body.textContent).not.toContain('secreto');
  });

  it('should show the code and the link to hand over without an email', () => {
    const component = create();
    component.invite();
    expect(service.invite).toHaveBeenCalledOnceWith('ana', '');
    expect(component.invitation()?.codigo).toBe('secreto');
    expect(component.inviteLink()).toMatch(/\/invitacion\?empresa=7$/);
  });

  it('should reject a malformed email', () => {
    const component = create();
    for (const email of ['ana', 'ana@local', 'ana @ejemplo.com']) {
      component.inviteEmail.setValue(email);
      component.invite();
    }
    expect(service.invite).not.toHaveBeenCalled();
  });
});
