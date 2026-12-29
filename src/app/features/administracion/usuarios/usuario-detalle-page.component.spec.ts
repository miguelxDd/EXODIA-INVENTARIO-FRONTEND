import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import type { SimulacionUsuario, UsuarioResponse } from '@core/models';
import { BodegaService, EstructuraEmpresaService, RolService, SessionService, UsuarioService } from '@core/services';
import { UsuarioDetallePageComponent } from './usuario-detalle-page.component';

const USER: UsuarioResponse = {
  usuarioId: 9, empresaId: 1, usuario: 'ana', activo: true, administrador: false, modulos: [], roles: [],
};
const PREVIEW: SimulacionUsuario = {
  acciones: [], agregadas: [], quitadas: [], noConcedibles: [], sesionesQueSeCerraran: 0, permitido: true, motivo: null,
};

describe('UsuarioDetallePageComponent', () => {
  let service: jasmine.SpyObj<RolService>;

  function create(username = 'admin') {
    service = jasmine.createSpyObj<RolService>('RolService', ['catalog', 'list', 'userActions', 'simulateUser', 'assign']);
    service.catalog.and.returnValue(of([]));
    service.list.and.returnValue(of([]));
    service.userActions.and.returnValue(of([]));
    service.simulateUser.and.returnValue(of(PREVIEW));
    service.assign.and.returnValue(of({ ...USER, roles: [{ id: 2, nombre: 'Vendedor', tipo: 'PLANTILLA' }] }));
    const users = jasmine.createSpyObj<UsuarioService>('UsuarioService', ['one']);
    users.one.and.returnValue(of(USER));
    const branches = jasmine.createSpyObj<EstructuraEmpresaService>('EstructuraEmpresaService', ['list']);
    branches.list.and.returnValue(of([]));
    const warehouses = jasmine.createSpyObj<BodegaService>('BodegaService', ['opcionesParaAlcance']);
    warehouses.opcionesParaAlcance.and.returnValue(of([]));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: RolService, useValue: service },
        { provide: UsuarioService, useValue: users },
        { provide: EstructuraEmpresaService, useValue: branches },
        { provide: BodegaService, useValue: warehouses },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '9' }) } } },
        {
          provide: SessionService,
          useValue: { username: () => username, can: () => true, canAny: () => true, companyName: () => 'Demo' },
        },
      ],
    });
    return TestBed.createComponent(UsuarioDetallePageComponent).componentInstance;
  }

  it('should simulate every change of roles before allowing to save', () => {
    const page = create();
    expect(page.canSave()).toBeFalse();
    page.selection.setValue([2]);
    expect(service.simulateUser).toHaveBeenCalledOnceWith(9, [2], null);
    expect(page.canSave()).toBeTrue();
    page.closeSessions.setValue(true);
    expect(service.simulateUser).toHaveBeenCalledWith(9, [2], true);
    page.save();
    expect(service.assign).toHaveBeenCalledOnceWith(9, [2], true);
  });

  it('should not save what the simulation rejects', () => {
    const page = create();
    service.simulateUser.and.returnValue(of({ ...PREVIEW, permitido: false, motivo: 'ACC-035' }));
    page.selection.setValue([2]);
    page.save();
    expect(service.assign).not.toHaveBeenCalled();
  });

  it('should not let people change their own roles', () => {
    const page = create('ana');
    page.selection.setValue([2]);
    expect(page.canAssign()).toBeFalse();
    expect(service.simulateUser).not.toHaveBeenCalled();
  });
});
