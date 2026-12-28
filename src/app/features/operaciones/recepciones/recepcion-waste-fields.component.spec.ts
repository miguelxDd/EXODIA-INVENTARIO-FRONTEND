import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { of, throwError } from 'rxjs';
import { RecepcionService } from '@core/services';
import { RecepcionWasteFieldsComponent } from './recepcion-waste-fields.component';

describe('RecepcionWasteFieldsComponent', () => {
  let service: jasmine.SpyObj<RecepcionService>;

  function setUp(cantidad: number | null) {
    service = jasmine.createSpyObj('RecepcionService', ['mermaSugerida']);
    service.mermaSugerida.and.returnValue(of(0.5));
    TestBed.configureTestingModule({ providers: [{ provide: RecepcionService, useValue: service }] });
    TestBed.overrideComponent(RecepcionWasteFieldsComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(RecepcionWasteFieldsComponent);
    const line = {
      productoId: new FormControl<number | null>(9),
      cantidad: new FormControl<number | null>(cantidad),
      cantidadMerma: new FormControl<number | null>(null),
      aplicarMermaSugerida: new FormControl(false, { nonNullable: true }),
    };
    fixture.componentRef.setInput('line', line);
    fixture.componentRef.setInput('index', 0);
    fixture.componentRef.setInput('bodegaId', 1);
    fixture.detectChanges();
    return { component: fixture.componentInstance, line };
  }

  it('should show the waste suggested for the product, warehouse and quantity', fakeAsync(() => {
    const { component } = setUp(10);

    tick(300);

    expect(service.mermaSugerida).toHaveBeenCalledOnceWith(9, 1, 10);
    expect(component.hint()).toContain('Merma sugerida: 0.5');
  }));

  it('should not ask without a quantity', fakeAsync(() => {
    setUp(null);

    tick(300);

    expect(service.mermaSugerida).not.toHaveBeenCalled();
  }));

  it('should say when the suggestion cannot be calculated', fakeAsync(() => {
    const { component, line } = setUp(null);
    service.mermaSugerida.and.returnValue(throwError(() => new Error('down')));

    line.cantidad.setValue(4);
    tick(300);

    expect(component.hint()).toContain('No se pudo calcular');
  }));
});
