import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { ADMINISTRACION_UI } from '@core/constants';
import { EstructuraEmpresaService, SessionService } from '@core/services';
import { SucursalesTabComponent } from './sucursales-tab.component';
import { branch, register, second } from './testing-data.spec';

const UI = ADMINISTRACION_UI.BRANCHES;

describe('SucursalesTabComponent', () => {
  let service: jasmine.SpyObj<EstructuraEmpresaService>;
  let admin: boolean;
  let modules: string[];

  beforeEach(() => {
    admin = false;
    modules = ['configuracion'];
    service = jasmine.createSpyObj<EstructuraEmpresaService>('EstructuraEmpresaService', ['list']);
    service.list.and.returnValue(of([branch(), second()]));
    TestBed.configureTestingModule({
      providers: [
        MessageService,
        { provide: EstructuraEmpresaService, useValue: service },
        {
          provide: SessionService,
          useValue: { can: (module: string) => modules.includes(module), isAdmin: () => admin, companyName: () => 'Exodia' },
        },
      ],
    });
  });

  const create = () => {
    const fixture = TestBed.createComponent(SucursalesTabComponent);
    fixture.detectChanges();
    return fixture;
  };
  const text = (fixture: ReturnType<typeof create>) => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const labels = (fixture: ReturnType<typeof create>) => Array.from(
    (fixture.nativeElement as HTMLElement).querySelectorAll('button[aria-label]'), b => b.getAttribute('aria-label')!);

  it('should draw the company, the head office and the branches with their registers', () => {
    const fixture = create();

    expect(service.list).toHaveBeenCalledWith(true);
    for (const expected of ['Exodia', 'Casa matriz', 'Caja 01', 'Sucursal 02', 'Caja 03', UI.WAREHOUSES_PENDING]) {
      expect(text(fixture)).toContain(expected);
    }
    expect(labels(fixture)).toContain(UI.ACTION_ON(UI.DEACTIVATE, 'Sucursal 02'));
    expect(labels(fixture)).toContain(UI.ACTION_ON(UI.NEW_REGISTER, 'Casa matriz'));
  });

  it('should name the button that folds each branch', () => {
    expect(labels(create())).toContain(UI.TOGGLE('Sucursal 02'));
  });

  it('should never offer to deactivate the head office', () => {
    expect(labels(create())).not.toContain(UI.ACTION_ON(UI.DEACTIVATE, 'Casa matriz'));
  });

  it('should offer only the activation of an inactive branch and no new registers in it', () => {
    service.list.and.returnValue(of([branch(), second({
      activa: false, estado: 'INACTIVA', puntosVenta: [register({ id: 13, nombre: 'Caja 03', activo: false })],
    })]));
    const found = labels(create());

    expect(found).toContain(UI.ACTION_ON(UI.ACTIVATE, 'Sucursal 02'));
    expect(found).not.toContain(UI.ACTION_ON(UI.NEW_REGISTER, 'Sucursal 02'));
    expect(found).not.toContain(UI.ACTION_ON(UI.ACTIVATE, 'Caja 03'));
  });

  it('should flag the codes that were not verified', () => {
    service.list.and.returnValue(of([branch({ codigosVerificados: false })]));

    expect(text(create())).toContain(UI.UNVERIFIED);
  });

  it('should be read only without the module nor the administrator role', () => {
    modules = ['ventas'];
    const fixture = create();

    expect(service.list).toHaveBeenCalledWith(false);
    expect(text(fixture)).toContain(UI.READ_ONLY);
    expect(text(fixture)).not.toContain(UI.NEW_BRANCH);
    expect(labels(fixture).some(label => label.startsWith(UI.EDIT))).toBeFalse();
  });

  it('should let an administrator without the module manage', () => {
    modules = [];
    admin = true;

    expect(text(create())).toContain(UI.NEW_BRANCH);
  });

  it('should explain a failed load and allow a retry', () => {
    service.list.and.returnValue(throwError(() => ({ status: 500 })));
    const fixture = create();
    expect(text(fixture)).toContain(UI.LOAD_ERROR);

    service.list.and.returnValue(of([branch()]));
    fixture.componentInstance.load();
    fixture.detectChanges();

    expect(text(fixture)).toContain('Caja 01');
  });

  it('should reload the tree after a change', () => {
    const page = create().componentInstance;
    service.list.calls.reset();

    page.stateChange.set({ branch: second(), activate: false });
    page.onStateChanged('hecho');

    expect(page.stateChange()).toBeNull();
    expect(service.list).toHaveBeenCalledTimes(1);
  });
});
