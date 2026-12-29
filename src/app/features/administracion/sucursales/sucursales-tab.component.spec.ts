import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MessageService } from 'primeng/api';
import { NEVER, of, throwError } from 'rxjs';
import { ADMINISTRACION_UI } from '@core/constants';
import { BodegaService, EstructuraEmpresaService, SessionService } from '@core/services';
import { PENDING_RECHECK_MS, SucursalesTabComponent } from './sucursales-tab.component';
import { branch, register, second, secondWarehouse, warehouse } from './testing-data.spec';

const UI = ADMINISTRACION_UI.BRANCHES;

describe('SucursalesTabComponent', () => {
  let service: jasmine.SpyObj<EstructuraEmpresaService>;
  let admin: boolean;
  let modules: string[];
  let warehouses: jasmine.SpyObj<BodegaService>;

  beforeEach(() => {
    admin = false;
    modules = ['configuracion', 'inventario'];
    warehouses = jasmine.createSpyObj<BodegaService>('BodegaService', ['listar']);
    warehouses.listar.and.returnValue(of([warehouse(), secondWarehouse()]));
    service = jasmine.createSpyObj<EstructuraEmpresaService>('EstructuraEmpresaService', ['list']);
    service.list.and.returnValue(of([branch(), second()]));
    TestBed.configureTestingModule({
      providers: [
        MessageService,
        provideRouter([]),
        { provide: BodegaService, useValue: warehouses },
        { provide: EstructuraEmpresaService, useValue: service },
        {
          provide: SessionService,
          useValue: {
            can: (action: string) => modules.includes(action.split('.')[0]),
            canAny: (...actions: string[]) => actions.some(action => action.endsWith('.supervisar') ? admin : modules.includes(action.split('.')[0])),
            companyName: () => 'Exodia',
          },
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
    for (const expected of ['Exodia', 'Casa matriz', 'Caja 01', 'Sucursal 02', 'Caja 03']) {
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

  const panels = (fixture: ReturnType<typeof create>) => Array.from(
    (fixture.nativeElement as HTMLElement).querySelectorAll('p-panel'), panel => panel.textContent ?? '');
  const links = (fixture: ReturnType<typeof create>) => Array.from(
    (fixture.nativeElement as HTMLElement).querySelectorAll('a'), a => a.getAttribute('href')!);

  it('should hang each warehouse from its branch with a single request', () => {
    const fixture = create();
    const [main, other] = panels(fixture);

    expect(warehouses.listar).toHaveBeenCalledOnceWith();
    expect(main).toContain('Bodega Central');
    expect(main).toContain('BOD-1');
    expect(main).toContain(UI.UNASSIGNED);
    expect(main).not.toContain('Bodega secundaria');
    expect(other).toContain('Bodega secundaria');
    expect(other).not.toContain(UI.UNASSIGNED);
    expect(links(fixture)).toContain('/catalogos/bodegas');
    expect(links(fixture)).toContain('/catalogos/bodegas?nuevaEn=S002');
  });

  it('should keep a warehouse without a known branch id in the head office', () => {
    warehouses.listar.and.returnValue(of([warehouse({ sucursal: { asignada: false } })]));

    expect(panels(create())[0]).toContain('Bodega Central');
  });

  it('should say that a branch has no warehouses and that they are loading', () => {
    warehouses.listar.and.returnValue(of([]));
    expect(panels(create())[1]).toContain(UI.NO_WAREHOUSES);

    warehouses.listar.and.returnValue(NEVER);
    expect(text(create())).toContain(UI.WAREHOUSES_LOADING);
  });

  it('should keep the tree when Inventory fails and retry only the warehouses', () => {
    warehouses.listar.and.returnValue(throwError(() => ({ status: 503 })));
    const fixture = create();
    expect(text(fixture)).toContain('Caja 03');
    expect(text(fixture)).toContain(UI.WAREHOUSES_UNAVAILABLE);
    expect(text(fixture)).toContain(ADMINISTRACION_UI.COMMON.RETRY);
    expect(text(fixture)).not.toContain(UI.NO_WAREHOUSES);

    warehouses.listar.and.returnValue(of([secondWarehouse()]));
    service.list.calls.reset();
    fixture.componentInstance.loadWarehouses();
    fixture.detectChanges();

    expect(text(fixture)).toContain('Bodega secundaria');
    expect(service.list).not.toHaveBeenCalled();
  });

  it('should draw the tree without warehouses nor requests without the Inventory module', () => {
    modules = ['configuracion'];
    const fixture = create();

    expect(warehouses.listar).not.toHaveBeenCalled();
    expect(text(fixture)).toContain(UI.WAREHOUSES_NO_ACCESS);
    expect(text(fixture)).toContain('Caja 03');
    expect(links(fixture).length).toBe(0);
  });

  it('should not offer a new warehouse in an inactive branch', () => {
    service.list.and.returnValue(of([branch(), second({ activa: false, estado: 'INACTIVA' })]));

    expect(links(create())).not.toContain('/catalogos/bodegas?nuevaEn=S002');
  });

  it('should offer no changes while a branch is being deactivated and ask again', fakeAsync(() => {
    service.list.and.returnValue(of([branch(), second({ activa: true, estado: 'DESACTIVANDO' })]));
    const fixture = create();
    const found = labels(fixture);

    expect(text(fixture)).toContain(UI.DEACTIVATING);
    for (const action of [UI.EDIT, UI.DEACTIVATE, UI.NEW_REGISTER]) {
      expect(found).not.toContain(UI.ACTION_ON(action, 'Sucursal 02'));
    }
    expect(found).not.toContain(UI.ACTION_ON(UI.EDIT, 'Caja 03'));
    expect(links(fixture)).not.toContain('/catalogos/bodegas?nuevaEn=S002');

    service.list.and.returnValue(of([branch(), second({ activa: false, estado: 'INACTIVA' })]));
    tick(PENDING_RECHECK_MS);
    fixture.detectChanges();

    expect(labels(fixture)).toContain(UI.ACTION_ON(UI.ACTIVATE, 'Sucursal 02'));
    expect(service.list).toHaveBeenCalledTimes(2);
    tick(PENDING_RECHECK_MS);
    expect(service.list).toHaveBeenCalledTimes(2);
  }));
});
