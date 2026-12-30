import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import type { RolDetalle } from '@core/models';
import { RolService } from '@core/services/rol.service';
import { SessionService } from '@core/services/session.service';
import { UsuarioService } from '@core/services/usuario.service';
import { CATALOG } from './matrix-utils.spec';
import { RolEditorPageComponent } from './rol-editor-page.component';

const ROLE: RolDetalle = {
  id: 30, codigo: 'caja', nombre: 'Caja', descripcion: null, tipo: 'EMPRESA', copiadoDe: null, acciones: 2, usuarios: 1,
  version: 4, activo: true, asignable: true, modificadoEn: null,
  permisos: ['ventas.venta.consultar', 'ventas.venta.crear'],
};

describe('RolEditorPageComponent', () => {
  let service: jasmine.SpyObj<RolService>;

  function create(held: string[], role: RolDetalle = ROLE) {
    service = jasmine.createSpyObj<RolService>('RolService',
      ['catalog', 'list', 'one', 'simulate', 'update', 'members', 'create']);
    service.catalog.and.returnValue(of(CATALOG));
    service.list.and.returnValue(of([role]));
    service.one.and.returnValue(of(role));
    service.members.and.returnValue(of([]));
    service.simulate.and.returnValue(of({
      agregadas: ['ventas.venta.anular'], quitadas: [], usuariosAfectados: 1, sesionesQueSeCerraran: 0, noConcedibles: [],
    }));
    const users = jasmine.createSpyObj<UsuarioService>('UsuarioService', ['list']);
    users.list.and.returnValue(of([]));
    const params = convertToParamMap({ id: String(role.id) });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: RolService, useValue: service },
        { provide: UsuarioService, useValue: users },
        { provide: ActivatedRoute, useValue: { paramMap: of(params), snapshot: { paramMap: params, queryParamMap: convertToParamMap({}) } } },
        {
          provide: SessionService,
          useValue: { actions: () => new Set(held), can: () => true, canAny: () => true, username: () => 'admin', companyName: () => 'Demo' },
        },
      ],
    });
    return TestBed.createComponent(RolEditorPageComponent).componentInstance;
  }

  const ALL = ['ventas.venta.consultar', 'ventas.venta.crear', 'ventas.venta.anular'];

  it('should lock a role holding actions the actor lacks', () => {
    const page = create(['ventas.venta.consultar']);
    expect(page.lock()).toContain('ventas.venta.crear');
    page.submit();
    expect(service.simulate).not.toHaveBeenCalled();
  });

  it('should lock a template', () => {
    expect(create(ALL, { ...ROLE, tipo: 'SISTEMA' }).lock()).toContain('rol del sistema');
  });

  it('should simulate before saving changed actions and send the version', () => {
    const page = create(ALL);
    service.update.and.returnValue(of(ROLE));
    page.selected.set(new Set(ALL));
    page.submit();
    expect(page.impact()?.summary).toBe('Afecta a 1 usuario; no se cerrará ninguna sesión.');
    expect(service.update).not.toHaveBeenCalled();
    page.confirmSave();
    expect(service.update).toHaveBeenCalledOnceWith(30, 4, jasmine.objectContaining({ cerrarSesiones: null }));
  });

  it('should offer to reload after a version conflict', () => {
    const page = create(ALL);
    service.update.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { codigo: 'ACC-033' } })));
    page.form.controls.nombre.setValue('Caja nueva');
    page.submit();
    expect(page.stale()).toBeTrue();
  });
});
