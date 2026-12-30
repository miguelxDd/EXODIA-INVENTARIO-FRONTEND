import { ListaPreciosService } from '@core/services';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { isObservable, of, throwError } from 'rxjs';
import { PreparacionLinea, ProductStock, ProductoResponse, Sucursal, UnidadSeleccion } from '@core/models';
import {
  CotizacionVentaService, ProductStockService, ProductoService, PromocionService, ScanScopeService, ScopeOptionsService, SessionService, VentaService,
} from '@core/services';
import { branch } from './registers.spec';
import { VentaFormPageComponent } from './venta-form-page.component';

const data: PreparacionLinea = {
  productoId: 2, sku: 'CLAV-2', nombre: 'Clavos', activo: true, unidadId: 3, unidadNombre: 'Kilogramo',
  manejaLote: true, manejaVencimiento: false, tratamientoIva: 'GRAVADO', precioSugerido: 2.5, origenPrecio: 'LISTA',
  existencias: 10,
};

describe('VentaFormPageComponent', () => {
  let ventas: jasmine.SpyObj<VentaService>;
  let listar: jasmine.Spy;
  let branches: Sucursal[];
  let activeBranch: number | null;
  let stock: Map<number, ProductStock>;

  beforeEach(() => {
    branches = [];
    activeBranch = null;
    stock = new Map();
    listar = jasmine.createSpy('listar').and.returnValue(of([]));
  });

  function create(response: PreparacionLinea = data, documento?: 'cotizacion') {
    ventas = jasmine.createSpyObj<VentaService>('VentaService', ['preparacion', 'crear', 'ejecutar', 'calcular']);
    ventas.preparacion.and.returnValue(of(response));
    ventas.calcular.and.returnValue(of());
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: VentaService, useValue: ventas }, { provide: ListaPreciosService, useValue: { canales: () => of([]) } },
        { provide: ProductStockService, useValue: { forSale: (warehouseId: number | null, warehouseName: string) =>
          ({ warehouseId, warehouseName, load: () => of(stock) }) } },
        { provide: PromocionService, useValue: { configuracion: () => of({ descuentoMaximo: 10, puedeAutorizar: false }) } },
        { provide: ScopeOptionsService, useValue: { branches: () => of(branches), warehouses: listar } },
        { provide: SessionService, useValue: { branchId: () => activeBranch, scope: () => null, can: () => true } },
        { provide: ProductoService, useValue: { obtenerPorId: () => of(), listar: () => of() } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({}), data: { documento } } } },
        { provide: CotizacionVentaService, useValue: {} },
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

  function scan(component: VentaFormPageComponent): string {
    const read = component['addScanned']({ id: 2, sku: 'CLAV-2', nombre: 'Clavos' } as ProductoResponse);
    let text = '';
    (isObservable(read) ? read : of(read)).subscribe(feedback => text = feedback.text);
    return text;
  }

  it('does not add a scanned product without stock in the warehouse', () => {
    const component = create();
    component.form.controls.bodegaId.setValue(3);
    stock.set(2, { available: false, text: '' });
    expect(scan(component)).toContain('no tiene existencias');
    expect(component.lines.length).toBe(0);
  });

  it('quotes a product without stock: it informs and does not block', () => {
    const component = create({ ...data, existencias: 0 }, 'cotizacion');
    component.form.controls.bodegaId.setValue(3);
    add(component, 5);
    expect(component.outOfStock()).toBeFalse();
    expect(component.lotPickers()[0]).toBeNull();
    expect(component.calculationRequest()?.ventaId ?? null).toBeNull();
  });

  it('adds a scanned product when it has stock or Inventory cannot say', () => {
    const component = create();
    component.form.controls.bodegaId.setValue(3);
    scan(component);
    stock.set(2, { available: true, text: '' });
    scan(component);
    expect(component.lines.at(0).controls.cantidad.value).toBe(2);
  });

  it('does not save a draft with a line the warehouse cannot serve', () => {
    const component = create({ ...data, existencias: 0 });
    add(component, 1);
    component.save();
    expect(component.outOfStock()).toBeTrue();
    expect(ventas.crear).not.toHaveBeenCalled();
  });

  it('forgets the reader notice when another product is added', () => {
    const component = create();
    const scopes = TestBed.inject(ScanScopeService);
    scopes.notify('warn', 'no se añadió');
    add(component, 1);
    expect(scopes.feedback()).toBeNull();
    scopes.notify('warn', 'no se añadió');
    component.form.controls.bodegaId.setValue(3);
    expect(scopes.feedback()).toBeNull();
  });

  it('asks for the warehouse before reading products', () => {
    const component = create();
    expect(scan(component)).toContain('Elige primero la bodega');
    expect(component.lines.length).toBe(0);
  });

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

  it('offers no lot on a line without stock and forgets the quick notice with the warehouse', () => {
    const component = create();
    component.form.patchValue({ clienteId: 1, bodegaId: 1 });
    add(component, 1);
    const line = component.lines.at(0);
    component.onUnit(line, unit({ unidadId: 3, factor: 1, cantidadBase: 1 }));
    component.flagLine(line, true);

    expect(component.lotPickers()[0]).toBeNull();
    expect(component.outOfStock()).toBeTrue();
    expect(component.quickNotice()).not.toBeNull();

    component.form.controls.bodegaId.setValue(2);
    expect(component.quickNotice()).toBeNull();
  });

  const twoBranches = () => [branch(1, true, [[1, true]]), branch(2, false, [[3, true]])];
  const readyLine = (component: VentaFormPageComponent) => {
    component.form.patchValue({ clienteId: 1, bodegaId: 1 });
    add(component, 1);
    component.onUnit(component.lines.at(0), unit({ unidadId: 3, factor: 1, cantidadBase: 1 }));
  };

  it('preselects the register of the head office and sends it', () => {
    branches = twoBranches();
    const component = create();
    expect(component.form.controls.puntoVentaId.value).toBe(1);
    expect(listar).toHaveBeenCalledWith(1);
    readyLine(component);
    component.form.controls.bodegaId.setValue(1);
    ventas.crear.and.returnValue(of());
    component.save();
    expect(ventas.crear.calls.mostRecent().args[0].puntoVentaId).toBe(1);
  });

  it('empties a warehouse of another branch when the register changes', () => {
    branches = twoBranches();
    listar.and.callFake((id?: number) => of([{ id: id === 3 || id === 2 ? 9 : 8, codigo: 'B', nombre: 'Bodega' }]));
    const component = create();
    component.form.controls.bodegaId.setValue(8);
    component.form.controls.puntoVentaId.setValue(3);
    expect(component.form.controls.bodegaId.value).toBeNull();
    expect(component.warehouseNotice()).toContain('Sucursal 02');
  });

  it('keeps the chosen warehouse in a company with one branch', () => {
    branches = [branch(1, true, [[1, true]])];
    const component = create();
    component.form.controls.bodegaId.setValue(8);
    component['loadRegisters']();

    expect(component.fixedRegister()!.label).toBe('Caja 01 · Casa matriz');
    expect(component.form.controls.bodegaId.value).toBe(8);
  });

  it('offers only the register of the active branch and preselects it', () => {
    branches = twoBranches();
    activeBranch = 2;
    const component = create();

    expect(component.registers().map(option => option.id)).toEqual([3]);
    expect(component.form.controls.puntoVentaId.value).toBe(3);
    expect(listar.calls.mostRecent().args[0]).toBe(2);
    expect(component.noRegister()).toBeFalse();
  });

  it('warns that there is no register within reach', () => {
    branches = [branch(1, true, [])];
    activeBranch = 1;
    const component = create();
    expect(component.noRegister()).toBeTrue();

    readyLine(component);
    ventas.crear.and.returnValue(throwError(() => ({ status: 422, error: { codigo: 'VEN-SUC-005', detail: 'x' } })));
    component.save();

    expect(component.saveError()).toContain('No tienes ninguna caja activa a tu alcance');
  });

  it('says that the warehouse is not available when the line answers out of scope', () => {
    const component = create();
    ventas.preparacion.and.returnValue(throwError(() => ({ status: 404, error: { codigo: 'ACC-105' } })));
    component.form.patchValue({ bodegaId: 1 });
    add(component, 1);

    expect(component.views()[0]).toEqual(jasmine.objectContaining({ failed: true, unavailable: true }));
  });

  it('shows the warehouse rule under the warehouse', () => {
    const component = create();
    readyLine(component);
    ventas.crear.and.returnValue(throwError(() => ({ status: 422, error: { codigo: 'VEN-SUC-002', detail: 'La bodega es de otra' } })));
    component.save();
    expect(component.fieldErrors.of('bodegaId')).toBe('La bodega es de otra');
    expect(component.saveError()).toBeNull();
  });

  it('offers no lot on a kit', () => {
    const component = create({ ...data, kit: true });
    component.form.patchValue({ bodegaId: 1 });
    add(component, 1);
    expect(component.lotPickers()[0]).toBeNull();
  });
});
