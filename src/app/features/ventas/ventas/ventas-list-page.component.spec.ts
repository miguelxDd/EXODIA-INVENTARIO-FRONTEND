import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { ScopeOptionsService, SessionService } from '@core/services';
import { VentaService } from '@core/services/venta.service';
import { branch } from './registers.spec';
import { VentasListPageComponent } from './ventas-list-page.component';

describe('VentasListPageComponent', () => {
  it('replaces the scanned number entry when it opens the sale, so going back does not reopen it', () => {
    const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ numero: 'VE-000010' }) } } },
        { provide: VentaService, useValue: { listar: () => of({ contenido: [{ id: 10, numero: 'VE-000010' }], total: 1 }) } },
        { provide: SessionService, useValue: { can: () => true, branchId: () => null } },
        { provide: ScopeOptionsService, useValue: { branches: () => of([]) } },
      ],
    });
    TestBed.overrideComponent(VentasListPageComponent, { set: { template: '', imports: [] } });

    TestBed.createComponent(VentasListPageComponent).componentInstance.load();

    expect(router.navigate).toHaveBeenCalledOnceWith(['/ventas/ventas', 10], { replaceUrl: true });
  });

  it('drops the register filter when another branch is chosen', () => {
    const listar = jasmine.createSpy('listar').and.returnValue(of({ contenido: [], total: 0 }));
    const branches = [branch(1, true, [[1, true]]), branch(2, false, [[3, false]])];
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: {} },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
        { provide: VentaService, useValue: { listar } },
        { provide: SessionService, useValue: { can: () => true, branchId: () => null } },
        { provide: ScopeOptionsService, useValue: { branches: () => of(branches) } },
      ],
    });
    TestBed.overrideComponent(VentasListPageComponent, { set: { template: '', imports: [] } });
    const component = TestBed.createComponent(VentasListPageComponent).componentInstance;

    component.register.setValue(1);
    component.branch.setValue(2);

    expect(listar.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ sucursalId: 2, puntoVentaId: null }));
  });

  it('filters by reservation and marks an expired one', () => {
    const listar = jasmine.createSpy('listar').and.returnValue(of({
      contenido: [{ id: 1, numero: 'VE-000001', tipoDocumento: '01', reservaEstado: 'APARTADA', reservaVenceEn: '2020-01-01T00:00:00Z' }],
      total: 1,
    }));
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: {} },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
        { provide: VentaService, useValue: { listar } },
        { provide: SessionService, useValue: { can: () => true, branchId: () => null } },
        { provide: ScopeOptionsService, useValue: { branches: () => of([]) } },
      ],
    });
    TestBed.overrideComponent(VentasListPageComponent, { set: { template: '', imports: [] } });
    const component = TestBed.createComponent(VentasListPageComponent).componentInstance;

    component.reservation.setValue('APARTADA');

    expect(listar.calls.mostRecent().args[0].reservaEstado).toBe('APARTADA');
    expect(component.hasFilters()).toBeTrue();
    expect(component.rows()[0].badge!.severity).toBe('warn');
  });
});
