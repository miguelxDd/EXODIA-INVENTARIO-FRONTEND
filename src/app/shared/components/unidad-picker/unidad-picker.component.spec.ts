import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ProductoResponse, UnidadSeleccion, UsoUnidad } from '@core/models';
import { PresentacionService, ProductoService } from '@core/services';
import { UnidadPickerComponent } from './unidad-picker.component';

const OPTIONS = {
  productoId: 7,
  unidadBaseId: 1,
  decimales: 0,
  opciones: [
    { unidadId: 1, presentacionId: null, nombre: 'Unidad', factor: 1, codigoMh: 59, decimales: 0, paraCompra: true, paraVenta: true },
    { unidadId: null, presentacionId: 5, nombre: 'Caja x24', factor: 24, codigoMh: 99, decimales: 6, paraCompra: true, paraVenta: false },
    { unidadId: null, presentacionId: 6, nombre: 'Blíster x10', factor: 10, codigoMh: 99, decimales: 6, paraCompra: true, paraVenta: true },
  ],
};

describe('UnidadPickerComponent', () => {
  let presentations: jasmine.SpyObj<PresentacionService>;
  let products: jasmine.SpyObj<ProductoService>;
  let fixture: ComponentFixture<UnidadPickerComponent>;
  let picker: UnidadPickerComponent;
  let emitted: (UnidadSeleccion | null)[];

  const create = (uso: UsoUnidad, cantidad: number | null = null) => {
    fixture = TestBed.createComponent(UnidadPickerComponent);
    picker = fixture.componentInstance;
    emitted = [];
    picker.selectionChange.subscribe(value => emitted.push(value));
    fixture.componentRef.setInput('productoId', 7);
    fixture.componentRef.setInput('uso', uso);
    fixture.componentRef.setInput('cantidad', cantidad);
    settle();
  };
  const settle = () => { fixture.detectChanges(); tick(250); fixture.detectChanges(); };
  const last = () => emitted[emitted.length - 1];

  beforeEach(() => {
    presentations = jasmine.createSpyObj<PresentacionService>('PresentacionService', ['equivalencias', 'convertir']);
    products = jasmine.createSpyObj<ProductoService>('ProductoService', ['porCodigo']);
    presentations.equivalencias.and.returnValue(of(OPTIONS));
    presentations.convertir.and.callFake((productoId, cantidad, opcion) => {
      const factor = OPTIONS.opciones.find(o => o.presentacionId === (opcion.presentacionId ?? null)
        && o.unidadId === (opcion.unidadId ?? null))!.factor;
      return of({ productoId, unidadId: null, presentacionId: null, cantidad, factor, cantidadBase: cantidad * factor, unidadBaseId: 1, decimales: 0 });
    });
    TestBed.configureTestingModule({
      imports: [UnidadPickerComponent],
      providers: [
        { provide: PresentacionService, useValue: presentations },
        { provide: ProductoService, useValue: products },
      ],
    });
  });

  it('should offer only the options allowed for the operation', fakeAsync(() => {
    create('venta');
    expect(picker.options().map(o => o.label)).toEqual(['Unidad', 'Blíster x10 (10 Unidad)']);
  }));

  it('should select the base unit and wait for a quantity', fakeAsync(() => {
    create('compra');
    expect(last()).toEqual(jasmine.objectContaining({ unidadId: 1, factor: 1, cantidadBase: null }));
    expect(presentations.convertir).not.toHaveBeenCalled();
  }));

  it('should show the equivalence of the captured quantity', fakeAsync(() => {
    create('compra', 2);
    picker.selectedKey.set('p5');
    settle();
    expect(last()).toEqual(jasmine.objectContaining({ presentacionId: 5, factor: 24, cantidadBase: 48, nombre: 'Caja x24' }));
    expect(fixture.nativeElement.textContent).toContain('2 Caja x24 = 48 Unidad');
  }));

  it('should report the server message when the quantity is not accepted', fakeAsync(() => {
    presentations.convertir.and.returnValue(throwError(() => ({ status: 422, error: { mensaje: 'No admite fracciones' } })));
    create('compra', 0.1);
    expect(last()).toEqual(jasmine.objectContaining({ cantidadBase: null, error: 'No admite fracciones' }));
  }));

  it('should select the presentation read from its barcode', fakeAsync(() => {
    products.porCodigo.and.returnValue(of({ id: 7, unidadBaseId: 1, presentacion: { id: 6, nombre: 'Blíster x10', factor: 10, activo: true } } as unknown as ProductoResponse));
    create('venta', 3);
    picker.selectByCode('750123');
    settle();
    expect(last()).toEqual(jasmine.objectContaining({ presentacionId: 6, cantidadBase: 30 }));
  }));

  it('should refuse a code that belongs to another product', fakeAsync(() => {
    products.porCodigo.and.returnValue(of({ id: 8, sku: 'X-1', nombre: 'Otro', unidadBaseId: 1 } as unknown as ProductoResponse));
    create('venta');
    picker.selectByCode('X-1');
    settle();
    expect(picker.scanMessage()).toContain('X-1 · Otro');
    expect(last()).toEqual(jasmine.objectContaining({ unidadId: 1 }));
  }));

  it('should preselect the option of a saved line', fakeAsync(() => {
    fixture = TestBed.createComponent(UnidadPickerComponent);
    fixture.componentRef.setInput('productoId', 7);
    fixture.componentRef.setInput('uso', 'compra');
    fixture.componentRef.setInput('initial', { presentacionId: 5 });
    settle();
    expect(fixture.componentInstance.selectedKey()).toBe('p5');
  }));
});
