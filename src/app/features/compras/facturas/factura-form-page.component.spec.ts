import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FacturaProveedorService, OrdenCompraService, ProductoCacheService, ProductoService, SessionService } from '@core/services';
import { FacturaFormPageComponent } from './factura-form-page.component';

describe('FacturaFormPageComponent', () => {
  const order = {
    id: 5, estado: 'RECIBIDA', proveedorId: 3,
    lineas: [
      { id: 11, productoId: 1, cantidad: 10, cantidadRecibida: 10, neto: 25, precioUnitario: 2.5 },
      { id: 12, productoId: 2, cantidad: 4, cantidadRecibida: 0, neto: 4, precioUnitario: 1 },
    ],
  };

  function create() {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ ordenId: '5' }) } } },
        { provide: OrdenCompraService, useValue: {
          listar: () => of({ contenido: [{ id: 5, numero: 'OC-000005', estado: 'RECIBIDA', fechaEmision: '2026-12-01' }] }),
          obtener: () => of(order),
        } },
        { provide: FacturaProveedorService, useValue: {
          codigos: () => of([{ codigo: 'AB', productoId: 2 }]),
          leerDte: () => of({ total: 4.52, iva: 0.52, percepcion: 0, retencionIva: 0, retencionRenta: 0,
            lineas: [{ tipo: 'PRODUCTO', codigo: 'AB', descripcion: 'x', cantidad: 4, precioUnitario: 1, descuento: 0, importe: 4 }] }),
        } },
        { provide: ProductoService, useValue: {} },
        { provide: ProductoCacheService, useValue: { ensure: () => undefined } },
        { provide: SessionService, useValue: { can: () => false } },
      ],
    });
    TestBed.overrideComponent(FacturaFormPageComponent, { set: { template: '', templateUrl: undefined, imports: [] } });
    return TestBed.createComponent(FacturaFormPageComponent).componentInstance;
  }

  it('proposes what was received at the net price and needs number, date and total without a file', () => {
    const component = create();

    expect(component.lines.getRawValue().map(l => [l.lineaOrdenId, l.cantidad, l.precioUnitario]))
      .toEqual([[11, 10, 2.5], [12, 4, 1]]);
    expect(component.computedSubtotal()).toBe(29);
    expect(typeof component.request()).toBe('string');

    component.form.patchValue({ numeroDocumento: 'A-1', fechaEmision: '2026-12-20', total: 32.77 });
    expect(component.request()).toEqual(jasmine.objectContaining({ ordenId: 5, total: 32.77 }));
  });

  it('matches the lines of a DTE by the provider code and sends the file', () => {
    const component = create();

    component.readDte('{}');

    expect(component.request()).toEqual(jasmine.objectContaining({
      dte: '{}', lineas: [jasmine.objectContaining({ lineaOrdenId: 12, codigoProveedor: 'AB', importe: 4 })],
    }));
  });
});
