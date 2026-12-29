import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import type { Rol, UsuarioResponse } from '@core/models';
import { RolService, SessionService, UsuarioService } from '@core/services';
import { UsuariosPageComponent } from './usuarios-page.component';

const role = (id: number, tipo: Rol['tipo'], codigo: string, extra: Partial<Rol> = {}): Rol => ({
  id, codigo, nombre: codigo, descripcion: null, tipo, copiadoDe: null, acciones: 1, usuarios: 0, version: 0,
  activo: true, asignable: true, modificadoEn: null, ...extra,
});

describe('UsuariosPageComponent invitations', () => {
  let service: jasmine.SpyObj<UsuarioService>;
  let roles: Rol[] = [];
  let permitted = true;

  beforeEach(() => {
    roles = [];
    permitted = true;
  });

  function create(users: UsuarioResponse[] = []) {
    service = jasmine.createSpyObj<UsuarioService>('UsuarioService', ['list', 'grantableModules', 'invite', 'create']);
    service.list.and.returnValue(of(users));
    service.grantableModules.and.returnValue(of([]));
    service.invite.and.returnValue(of({ empresaId: 7, codigo: 'secreto', expiraEn: '2026-12-27T10:00:00Z' }));
    service.create.and.returnValue(of({ usuarioId: 3, empresaId: 7, usuario: 'beto', activo: true, administrador: false, modulos: [], roles: [] }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: RolService, useValue: { list: () => of(roles), catalog: () => of([]), one: (id: number) => of({ id, permisos: [] }) } },
        { provide: UsuarioService, useValue: service },
        { provide: SessionService, useValue: { username: () => 'admin', actions: () => new Set<string>(), canAny: () => true, can: () => permitted, isAdmin: () => true, companyName: () => 'Demo' } },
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
    expect(service.invite).toHaveBeenCalledOnceWith('ana', 'ana@ejemplo.com', undefined, []);
    expect(component.sentTo()).toBe('ana@ejemplo.com');
    expect(component.invitation()).toBeNull();
    await component.render();
    expect(document.body.textContent).toContain('Se envió la invitación a ana@ejemplo.com.');
    expect(document.body.textContent).not.toContain('secreto');
  });

  it('should show the code and the link to hand over without an email', () => {
    const component = create();
    component.invite();
    expect(service.invite).toHaveBeenCalledOnceWith('ana', '', undefined, []);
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

  it('should invite with company roles and the module ones from the advanced option', () => {
    roles = [
      role(4, 'PROPIO', 'Caja'), role(2, 'PLANTILLA', 'Vendedor'), role(19, 'HEREDADO', 'heredado_ventas'),
      role(20, 'HEREDADO', 'heredado_ventas_admin', { asignable: false }),
    ];
    const component = create();
    expect(component.roleChoices().map(o => o.value)).toEqual([4, 2]);
    expect(component.moduleRoleChoices().map(o => o.value)).toEqual([19]);
    component.inviteRoles.setValue([4]);
    component.inviteModuleRoles.setValue([19]);
    component.invite();
    expect(service.invite).toHaveBeenCalledOnceWith('ana', '', undefined, [4, 19]);
  });

  it('should show the module permissions as an advanced option of the roles', async () => {
    roles = [role(2, 'PLANTILLA', 'Vendedor')];
    const component = create();
    component.openCreate();
    await component.render();
    expect(document.querySelector('details.advanced summary')?.textContent).toContain('Opciones avanzadas');
    expect(document.body.textContent).toContain('Aún no elegiste ningún rol');
  });

  it('should create a user with the chosen roles and without the field when there are none', () => {
    const component = create();
    component.openCreate();
    component.createForm.patchValue({ usuario: 'beto', clave: 'una clave de prueba larga', roles: [4] });
    component.create();
    component.openCreate();
    component.createForm.patchValue({ usuario: 'beto', clave: 'una clave de prueba larga' });
    component.create();
    expect(service.create.calls.argsFor(0)[0].roles).toEqual([4]);
    expect('roles' in service.create.calls.argsFor(1)[0]).toBeFalse();
  });

  it('should not offer roles without the permission to assign them', () => {
    permitted = false;
    roles = [role(4, 'PROPIO', 'Caja')];
    const component = create();
    expect(component.canPickRoles()).toBeFalse();
    expect(component.roleChoices()).toEqual([]);
  });

  it('should name every icon button of a user row', async () => {
    const component = create([{ usuarioId: 2, empresaId: 7, usuario: 'ana', activo: true, administrador: false, modulos: [], roles: [] }]);
    await component.render();
    const names = Array.from(document.querySelectorAll('.row-actions button'), b => b.getAttribute('aria-label'));
    expect(names).toEqual(['Ver actividad: ana', 'Detalle y roles: ana', 'Alcance: ana', 'Desactivar: ana', 'Sesiones y contraseña: ana', 'Cerrar sesiones: ana']);
  });
});
