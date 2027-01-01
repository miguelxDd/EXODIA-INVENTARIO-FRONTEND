import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { BodegaService, OrdenCompraService } from '@core/services';
import { RecepcionesPageComponent } from './recepciones-page.component';

describe('RecepcionesPageComponent', () => {
  it('asks again from the first page with the chosen filters and drops an emptied date', () => {
    const recepciones = jasmine.createSpy('recepciones').and.returnValue(of({ contenido: [], total: 0 }));
    TestBed.configureTestingModule({
      imports: [RecepcionesPageComponent],
      providers: [
        provideRouter([]),
        { provide: OrdenCompraService, useValue: { recepciones } },
        { provide: BodegaService, useValue: { opciones: () => of([{ id: 1, codigo: 'BOD', nombre: 'Central' }]) } },
      ],
    });
    TestBed.overrideComponent(RecepcionesPageComponent, { set: { template: '' } });
    const component = TestBed.createComponent(RecepcionesPageComponent).componentInstance;
    component.first.set(20);
    component.filters.patchValue({ otraBodega: true, desde: '' });
    expect(component.warehouses()).toEqual([{ value: 1, label: 'BOD · Central' }]);
    expect(recepciones.calls.mostRecent().args).toEqual(
      [jasmine.objectContaining({ otraBodega: true, desde: null }), 0, 20]);
  });
});
