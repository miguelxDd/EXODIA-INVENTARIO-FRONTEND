import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { EquivalenciaUnidadResponse } from '@core/models';
import { EquivalenciaUnidadService, UnidadService } from '@core/services';
import { EquivalenciasListaComponent } from './equivalencias-lista.component';

const unit = (id: number, nombre: string, activo = true) => ({ id, nombre, codigo: nombre, abreviatura: nombre, activo });
const rule = (id: number, productoId: number | null, activo = true): EquivalenciaUnidadResponse =>
  ({ id, productoId, unidadOrigenId: 1, unidadDestinoId: 2, factor: 12, operacion: 'MULTIPLICAR', activo, version: 3 });

describe('EquivalenciasListaComponent', () => {
  let fixture: ComponentFixture<EquivalenciasListaComponent>;
  let component: EquivalenciasListaComponent;
  let service: jasmine.SpyObj<EquivalenciaUnidadService>;

  beforeEach(() => {
    service = jasmine.createSpyObj('EquivalenciaUnidadService', ['listar', 'crear', 'actualizar', 'cambiarEstado']);
    service.listar.and.callFake(filtros => of(filtros.productoId ? [rule(10, 5)] : [rule(1, null), rule(2, null, false)]));
    TestBed.configureTestingModule({
      imports: [EquivalenciasListaComponent],
      providers: [
        provideNoopAnimations(), provideRouter([]), MessageService, ConfirmationService,
        { provide: EquivalenciaUnidadService, useValue: service },
        { provide: UnidadService, useValue: { listar: (f?: { activo?: boolean }) => of(f?.activo === false ? [] : [unit(1, 'Caja'), unit(2, 'und')]) } },
      ],
    });
    fixture = TestBed.createComponent(EquivalenciasListaComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('canWrite', true);
  });

  const forProduct = () => {
    fixture.componentRef.setInput('producto', { id: 5 });
    fixture.detectChanges();
  };

  it('should list the product rules with the active company ones, which are read only there', () => {
    forProduct();
    expect(component.rows().map(r => [r.rule.id, r.editable, r.overridden])).toEqual([[10, true, false], [1, false, true]]);
  });

  it('should create a rule for the product and keep the key while the same data is retried', () => {
    forProduct();
    service.crear.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    component.form.setValue({ unidadOrigenId: 1, unidadDestinoId: 2, operacion: 'MULTIPLICAR', factor: 12 });
    expect(component.preview()).toBe('1 Caja = 12 und');
    component.save();
    component.save();
    const [first, second] = service.crear.calls.allArgs();
    expect(first[0].productoId).toBe(5);
    expect(second[1]).toBe(first[1]);
    expect(component.saveError()).toBeTruthy();
  });

  it('should reload and leave the edition when the version is stale', () => {
    fixture.detectChanges();
    service.actualizar.and.returnValue(throwError(() =>
      new HttpErrorResponse({ status: 409, error: { detail: 'Versión desactualizada' } })));
    component.edit(rule(1, null));
    component.save();
    expect(service.actualizar).toHaveBeenCalledWith(rule(1, null), 12, 'MULTIPLICAR');
    expect(component.editing()).toBeNull();
    expect(component.saveError()).toContain('Versión desactualizada');
    expect(service.listar).toHaveBeenCalledTimes(2);
  });

  it('should reject a rule between the same unit', () => {
    fixture.detectChanges();
    component.form.setValue({ unidadOrigenId: 1, unidadDestinoId: 1, operacion: 'MULTIPLICAR', factor: 2 });
    component.save();
    expect(component.sameUnit()).toBeTrue();
    expect(service.crear).not.toHaveBeenCalled();
  });
});
