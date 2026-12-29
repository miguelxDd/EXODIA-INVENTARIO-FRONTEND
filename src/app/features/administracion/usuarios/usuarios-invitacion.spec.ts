import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import type { UsuarioResponse } from '@core/models';
import { SessionService, UsuarioService } from '@core/services';
import { UsuariosPageComponent } from './usuarios-page.component';

describe('UsuariosPageComponent invitations', () => {
  let service: jasmine.SpyObj<UsuarioService>;

  function create(users: UsuarioResponse[] = []) {
    service = jasmine.createSpyObj<UsuarioService>('UsuarioService', ['list', 'grantableModules', 'invite']);
    service.list.and.returnValue(of(users));
    service.grantableModules.and.returnValue(of([]));
    service.invite.and.returnValue(of({ empresaId: 7, codigo: 'secreto', expiraEn: '2026-12-27T10:00:00Z' }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: UsuarioService, useValue: service },
        { provide: SessionService, useValue: { username: () => 'admin', canAny: () => true, companyName: () => 'Demo' } },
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
    expect(service.invite).toHaveBeenCalledOnceWith('ana', 'ana@ejemplo.com', undefined);
    expect(component.sentTo()).toBe('ana@ejemplo.com');
    expect(component.invitation()).toBeNull();
    await component.render();
    expect(document.body.textContent).toContain('Se envió la invitación a ana@ejemplo.com.');
    expect(document.body.textContent).not.toContain('secreto');
  });

  it('should show the code and the link to hand over without an email', () => {
    const component = create();
    component.invite();
    expect(service.invite).toHaveBeenCalledOnceWith('ana', '', undefined);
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

  it('should name every icon button of a user row', async () => {
    const component = create([{ usuarioId: 2, empresaId: 7, usuario: 'ana', activo: true, administrador: false, modulos: [], roles: [] }]);
    await component.render();
    const names = Array.from(document.querySelectorAll('.row-actions button'), b => b.getAttribute('aria-label'));
    expect(names).toEqual(['Ver actividad: ana', 'Detalle y roles: ana', 'Alcance: ana', 'Desactivar: ana', 'Sesiones y contraseña: ana', 'Cerrar sesiones: ana']);
  });
});
