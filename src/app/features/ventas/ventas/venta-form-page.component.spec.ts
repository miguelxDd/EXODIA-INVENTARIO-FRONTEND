import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PreparacionLinea, UnidadSeleccion } from '@core/models';
import { BodegaService, ProductoService, PromocionService, VentaService } from '@core/services';
import { VentaFormPageComponent } from './venta-form-page.component';

const data: PreparacionLinea = {
  productoId: 2, sku: 'CLAV-2', nombre: 'Clavos', activo: true, unidadId: 3, unidadNombre: 'Kilogramo',
  manejaLote: true, manejaVencimiento: false, tratamientoIva: 'GRAVADO', precioSugerido: 2.5, origenPrecio: 'LISTA',
  existencias: 10,
};

describe('VentaFormPageComponent', () => {
  let ventas: jasmine.SpyObj<VentaService>;

  function create(response: PreparacionLinea = data) {
    ventas = jasmine.createSpyObj<VentaService>('VentaService', ['preparacion', 'crear', 'ejecutar', 'calcular']);
    ventas.preparacion.and.returnValue(of(response));
    ventas.calcular.and.returnValue(of());
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: VentaService, useValue: ventas },
        { provide: PromocionService, useValue: { configuracion: () => of({ descuentoMaximo: 10, puedeAutorizar: false }) } },
        { provide: BodegaService, useValue: { listar: () => of([]) } },
        { provide: ProductoService, useValue: { obtenerPorId: () => of(), listar: () => of() } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({}) } } },
      ],
    });
    TestBed.overrideComponent(VentaFormPageComponent, { set: { template: '', imports: [] } });
    return TestBed.createComponent(VentaFormPageComponent).componentInstance;
  }

  function add(component: VentaFormPageComponent, quantity: number): void {
    component.quickProduct.setValue(2);
    component.quickQuantity.setValue(quantity);
    component.addQuick();
  }

  it('preloads the unit and the suggested price of the product', () => {
    const component = create();
    add(component, 2);
    const line = component.lines.at(0).getRawValue();
    expect(line.unidadId).toBe(3);
    expect(line.precioUnitario).toBe(2.5);
    expect(line.cantidad).toBe(2);
    expect(component.blocked()).toBeFalse();
  });

  it('adds up the quantity of a repeated product', () => {
    const component = create();
    add(component, 2);
    add(component, 3);
    expect(component.lines.length).toBe(1);
    expect(component.lines.at(0).controls.cantidad.value).toBe(5);
  });

  it('keeps the price typed by the user when the header changes', () => {
    const component = create();
    add(component, 1);
    component.lines.at(0).controls.precioUnitario.setValue(9);
    component.lines.at(0).controls.precioUnitario.markAsDirty();
    component.form.controls.tipoDocumento.setValue('03');
    expect(component.lines.at(0).controls.precioUnitario.value).toBe(9);
  });

  it('does not confirm when a line exceeds the stock', () => {
    const component = create();
    add(component, 11);
    component.save(true);
    expect(component.blocked()).toBeTrue();
    expect(ventas.crear).not.toHaveBeenCalled();
  });

  it('asks the server for promotions only when every line is complete', () => {
    const component = create();
    component.addLine();
    expect(component.calculationRequest()).toBeNull();
    component.lines.clear();
    add(component, 3);
    component.form.controls.cupon.setValue(' dos ');
    const request = component.calculationRequest()!;
    expect(request.cupon).toBe('dos');
    expect(request.lineas).toEqual([{ productoId: 2, unidadId: 3, cantidad: 3, precioUnitario: 2.5, descuento: 0 }]);
  });

  it('converts the discount when the type changes and restores it when toggled back', () => {
    const component = create();
    add(component, 1);
    const line = component.lines.at(0);
    line.controls.precioUnitario.setValue(1.25);
    line.controls.tipoDescuento.setValue('PORCENTAJE');
    line.controls.descuento.setValue(10);
    expect(component.discounts()[0].amount).toBe(0.13);
    line.controls.tipoDescuento.setValue('MONTO');
    expect(line.controls.descuento.value).toBe(0.13);
    line.controls.tipoDescuento.setValue('PORCENTAJE');
    expect(line.controls.descuento.value).toBe(10);
  });

  it('sends the percentage and recalculates its amount with the quantity', () => {
    const component = create();
    add(component, 2);
    const line = component.lines.at(0);
    line.controls.tipoDescuento.setValue('PORCENTAJE');
    line.controls.descuento.setValue(10);
    line.controls.cantidad.setValue(4);
    expect(component.discounts()[0].amount).toBe(1);
    expect(component.calculationRequest()!.lineas[0]).toEqual(
      { productoId: 2, unidadId: 3, cantidad: 4, precioUnitario: 2.5, tipoDescuento: 'PORCENTAJE', descuentoPorcentaje: 10 });
  });

  it('rejects a percentage above one hundred', () => {
    const component = create();
    add(component, 1);
    component.lines.at(0).controls.tipoDescuento.setValue('PORCENTAJE');
    component.lines.at(0).controls.descuento.setValue(101);
    expect(component.lines.at(0).hasError('discount')).toBeTrue();
  });

  it('names the limit of the company in the warning', () => {
    expect(create().authorizationWarning()).toContain('10 %');
  });

  const unit = (patch: Partial<UnidadSeleccion>): UnidadSeleccion =>
    ({ nombre: 'Blíster ×10', factor: 10, decimales: 0, cantidadBase: 30, error: null, ...patch });

  it('prices the line again when another presentation is chosen', () => {
    const component = create();
    add(component, 1);
    const line = component.lines.at(0);
    component.onUnit(line, unit({ unidadId: 3, factor: 1, cantidadBase: 1 }));
    line.controls.precioUnitario.setValue(9);
    line.controls.precioUnitario.markAsDirty();
    ventas.preparacion.and.returnValue(of({ ...data, unidadId: null, presentacionId: 7, precioSugerido: 25 }));
    component.onUnit(line, unit({ presentacionId: 7 }));
    expect(ventas.preparacion.calls.mostRecent().args[0].presentacionId).toBe(7);
    expect(line.controls.precioUnitario.value).toBe(25);
    expect(line.controls.unidadId.value).toBeNull();
    expect(component.calculationRequest()!.lineas[0].presentacionId).toBe(7);
  });

  it('compares the stock in base units', () => {
    const component = create();
    add(component, 3);
    component.onUnit(component.lines.at(0), unit({ presentacionId: 7 }));
    expect(component.blocked()).toBeTrue();
  });

  it('does not save while a unit is still being calculated', () => {
    const component = create();
    component.form.patchValue({ clienteId: 1, bodegaId: 1 });
    add(component, 1);
    component.onUnit(component.lines.at(0), null);
    component.save();
    expect(ventas.crear).not.toHaveBeenCalled();
    expect(component.saveError()).toBeTruthy();
  });

  it('warns only when the requested option is replaced on the first answer', () => {
    const component = create();
    add(component, 1);
    const line = component.lines.at(0);
    component.onUnit(line, unit({ unidadId: 3, factor: 1, cantidadBase: 1 }));
    component.onUnit(line, unit({ presentacionId: 7, cantidadBase: 10 }));
    expect(component.views()[0]!.unitChanged).toBeFalse();
  });

  it('sends the chosen lot and container, and forgets them when the warehouse changes', () => {
    const component = create();
    component.form.patchValue({ clienteId: 1, bodegaId: 1 });
    add(component, 1);
    const line = component.lines.at(0);
    component.onUnit(line, unit({ unidadId: 3, factor: 1, cantidadBase: 1 }));
    expect(component.lotPickers()[0]).toEqual(jasmine.objectContaining({ productoId: 2, bodegaId: 1 }));
    component.chooseLot(line, { numeroLote: 'LP-LARGO', contenedorId: 8 });
    ventas.crear.and.returnValue(of());
    component.save();
    expect(ventas.crear.calls.mostRecent().args[0].lineas[0])
      .toEqual(jasmine.objectContaining({ numeroLote: 'LP-LARGO', contenedorId: 8 }));
    component.form.controls.bodegaId.setValue(2);
    expect(line.getRawValue().numeroLote).toBeNull();
    expect(line.getRawValue().contenedorId).toBeNull();
  });

  it('offers no lot on a kit', () => {
    const component = create({ ...data, kit: true });
    component.form.patchValue({ bodegaId: 1 });
    add(component, 1);
    expect(component.lotPickers()[0]).toBeNull();
  });
});
