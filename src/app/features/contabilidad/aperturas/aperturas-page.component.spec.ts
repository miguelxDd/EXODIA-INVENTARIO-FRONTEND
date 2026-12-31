import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { ContabilidadService } from '@core/services';
import { AperturasPageComponent } from './aperturas-page.component';

describe('AperturasPageComponent', () => {
  function create(api: object) {
    TestBed.configureTestingModule({ providers: [{ provide: ContabilidadService, useValue: api }] });
    TestBed.overrideComponent(AperturasPageComponent, { set: { template: '', providers: [{ provide: MessageService, useValue: { add: () => undefined } }] } });
    return TestBed.createComponent(AperturasPageComponent).componentInstance;
  }

  it('proposes the main book and does not send an incomplete opening', () => {
    const crearApertura = jasmine.createSpy('crearApertura');
    const component = create({ libros: () => of([{ id: 1 }, { id: 2, principal: true }]), cuentas: () => of([]), aperturas: () => of([]), crearApertura });
    component.open();
    component.save();
    expect(component.form.controls.libroId.value).toBe(2);
    expect(crearApertura).not.toHaveBeenCalled();
  });
});
