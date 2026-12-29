import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { BodegaPendiente, BodegaResponse, Sucursal } from '@core/models';
import { BodegaService } from '@core/services';
import { PendingBranchComponent } from './pending-branch.component';

describe('PendingBranchComponent', () => {
  const branches = [
    { id: 10, codigo: '001', nombre: 'Casa matriz', activa: true },
    { id: 11, codigo: '002', nombre: 'Cerrada', activa: false },
  ] as Sucursal[];
  const pending: BodegaPendiente[] = [
    { id: 1, codigo: 'BC', nombre: 'Central', activa: true },
    { id: 2, codigo: 'BV', nombre: 'Vieja', activa: false },
  ];
  let service: jasmine.SpyObj<BodegaService>;
  let fixture: ComponentFixture<PendingBranchComponent>;
  let component: PendingBranchComponent;

  const create = () => {
    fixture = TestBed.createComponent(PendingBranchComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('branches', branches);
    fixture.detectChanges();
  };

  beforeEach(() => {
    service = jasmine.createSpyObj('BodegaService', ['sucursalPendiente', 'asignarSucursal']);
    service.sucursalPendiente.and.returnValue(of(pending));
    service.asignarSucursal.and.returnValue(of({} as BodegaResponse));
    TestBed.configureTestingModule({
      imports: [PendingBranchComponent],
      providers: [{ provide: BodegaService, useValue: service }],
    });
  });

  it('should warn with the number of pending warehouses and offer only active branches', () => {
    create();

    expect(fixture.nativeElement.textContent).toContain('Hay 2 bodegas sin sucursal');
    expect(component.rows()[1].label).toBe('BV · Vieja (inactiva)');
    expect(component.branchOptions()).toEqual([{ id: 10, label: '001 · Casa matriz' }]);
  });

  it('should assign the chosen branch and drop the warehouse from the list', () => {
    create();
    const assigned = jasmine.createSpy('assigned');
    component.assigned.subscribe(assigned);
    component.choose(1, 10);
    component.assign(component.rows()[0]);

    expect(service.asignarSucursal).toHaveBeenCalledOnceWith(1, 10);
    expect(component.rows().map(r => r.id)).toEqual([2]);
    expect(component.done()).toContain('001 · Casa matriz');
    expect(assigned).toHaveBeenCalled();
  });

  it('should reload when somebody else assigned it first', () => {
    service.asignarSucursal.and.returnValue(throwError(() => (
      { status: 409, error: { codigoError: 'INV-SUC-004', mensaje: 'La bodega BC ya tiene sucursal' } })));
    create();
    component.choose(1, 10);
    component.assign(component.rows()[0]);

    expect(component.failure()).toContain('ya tiene sucursal');
    expect(service.sucursalPendiente).toHaveBeenCalledTimes(2);
  });

  it('should stay silent when the list cannot be read', () => {
    service.sucursalPendiente.and.returnValue(throwError(() => ({ status: 404 })));
    create();

    expect(component.rows()).toEqual([]);
    expect(fixture.nativeElement.textContent).not.toContain('sin sucursal');
  });
});
