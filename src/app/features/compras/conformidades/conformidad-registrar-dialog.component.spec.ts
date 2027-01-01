import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ConformidadService } from '@core/services';
import { ConformidadRegistrarDialogComponent } from './conformidad-registrar-dialog.component';

describe('ConformidadRegistrarDialogComponent', () => {
  const order = {
    id: 5, numero: 'OC-000005',
    lineas: [
      { id: 1, tipoLinea: 'BIEN', productoId: 9, saldo: 3 },
      { id: 2, tipoLinea: 'SERVICIO', productoId: null, descripcion: 'Flete', saldo: 4, unidadNombre: 'Viaje' },
      { id: 3, tipoLinea: 'GASTO', productoId: null, descripcion: 'Papelería', saldo: 2, unidadNombre: 'Lote' },
    ],
  };

  function create(registrar: jasmine.Spy) {
    TestBed.configureTestingModule({ providers: [{ provide: ConformidadService, useValue: { registrar } }] });
    TestBed.overrideComponent(ConformidadRegistrarDialogComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(ConformidadRegistrarDialogComponent);
    fixture.componentRef.setInput('order', order);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('sends only the service lines with a quantity, and puts a rejection under its row', () => {
    const registrar = jasmine.createSpy('registrar').and.returnValue(throwError(() => new HttpErrorResponse({
      status: 409,
      error: { codigo: 'COM-CNF-002', errores: [{ campo: 'lineas[0].cantidad', mensaje: 'Supera lo pendiente' }] },
    })));
    const component = create(registrar);
    expect(component.rows.map(r => r.line.id)).toEqual([2, 3]);

    component.form.controls.lineas.at(1).controls.cantidad.setValue(2);
    component.save();

    expect(registrar.calls.mostRecent().args[0].lineas).toEqual([{ lineaOrdenId: 3, cantidad: 2 }]);
    expect(component.errors.of('lineas.1.cantidad')).toBe('Supera lo pendiente');
  });

  it('does not send more than what is pending, nor an empty act', () => {
    const registrar = jasmine.createSpy('registrar').and.returnValue(of({}));
    const component = create(registrar);

    component.save();
    component.form.controls.lineas.at(0).controls.cantidad.setValue(5);
    component.save();

    expect(registrar).not.toHaveBeenCalled();
    expect(component.overError(0)).not.toBeNull();
  });
});
