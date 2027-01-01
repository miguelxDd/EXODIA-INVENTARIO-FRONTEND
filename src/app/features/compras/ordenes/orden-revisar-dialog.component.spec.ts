import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { OrdenCompra, RevisionOrden } from '@core/models';
import { ProductoCacheService, RevisionOrdenService } from '@core/services';
import { OrdenRevisarDialogComponent } from './orden-revisar-dialog.component';

const ORDER = {
  id: 9, numero: 'OC-000009', version: 4, fechaEntregaEsperada: '2027-01-10',
  lineas: [
    { id: 1, productoId: null, descripcion: 'Flete', cantidad: 10, cantidadRecibida: 4, saldo: 6, precioUnitario: 12, descuento: 0 },
    { id: 2, productoId: null, descripcion: 'Arena', cantidad: 5, cantidadRecibida: 5, saldo: 0, precioUnitario: 3 },
  ],
} as unknown as OrdenCompra;

describe('OrdenRevisarDialogComponent', () => {
  const api = jasmine.createSpyObj<RevisionOrdenService>('RevisionOrdenService', ['proponer']);

  function create() {
    TestBed.configureTestingModule({
      imports: [OrdenRevisarDialogComponent],
      providers: [{ provide: RevisionOrdenService, useValue: api }, { provide: ProductoCacheService, useValue: {} }],
    });
    const fixture = TestBed.createComponent(OrdenRevisarDialogComponent);
    fixture.componentRef.setInput('order', ORDER);
    fixture.componentInstance.ngOnInit();
    return fixture.componentInstance;
  }

  it('sends only the changed lines, with the version of the order', () => {
    const dialog = create();
    expect(dialog.lines.map(l => l.id)).toEqual([1]);
    expect(dialog.request().request).toBeNull();
    dialog.form.controls.motivo.setValue('Menos cantidad');
    dialog.form.controls.lineas.at(0).controls.cantidadPendiente.setValue(0);
    expect(dialog.request().request).toEqual({
      version: 4, motivo: 'Menos cantidad', lineas: [{ lineaOrdenId: 1, cantidadPendiente: 0 }],
    });
  });

  it('hands a conflict back so the order is read again', () => {
    api.proponer.and.returnValue(throwError(() => ({ status: 409 })));
    const dialog = create();
    const stale = jasmine.createSpy('stale');
    dialog.stale.subscribe(stale);
    dialog.form.controls.motivo.setValue('Precio nuevo');
    dialog.form.controls.lineas.at(0).controls.precioUnitario.setValue(11);
    dialog.save();
    expect(stale).toHaveBeenCalled();
    expect(api.proponer.calls.mostRecent().args[1].lineas[0].precioUnitario).toBe(11);
  });

  it('closes after proposing', () => {
    api.proponer.and.returnValue(of({} as RevisionOrden));
    const dialog = create();
    const proposed = jasmine.createSpy('proposed');
    dialog.proposed.subscribe(proposed);
    dialog.form.controls.motivo.setValue('Nueva fecha');
    dialog.form.controls.fechaEntregaEsperada.setValue(new Date(2027, 0, 20));
    dialog.save();
    expect(proposed).toHaveBeenCalled();
    expect(api.proponer.calls.mostRecent().args[1].fechaEntregaEsperada).toBe('2027-01-20');
  });
});
