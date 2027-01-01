import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { EMPTY, of, throwError } from 'rxjs';
import { BodegaResponse, Sucursal, UnidadSeleccion } from '@core/models';
import { OrdenCompraService, ScopeOptionsService, SessionService } from '@core/services';
import { OrdenFormPageComponent } from './orden-form-page.component';

describe('OrdenFormPageComponent', () => {
  const box: UnidadSeleccion = { presentacionId: 4, nombre: 'Caja ×24', factor: 24, decimales: 0, cantidadBase: 48, error: null };
  const head = { id: 1, nombre: 'Casa matriz', codigo: 'M001', esCasaMatriz: true, activa: true } as Sucursal;
  const north = { id: 2, nombre: 'Norte', codigo: 'S002', esCasaMatriz: false, activa: true } as Sucursal;
  let orders: jasmine.SpyObj<OrdenCompraService>;
  let warehouses: jasmine.Spy;
  let fixture: ComponentFixture<OrdenFormPageComponent>;

  function create(branches: Sucursal[] = [head], session: { active?: number; restricted?: number[] } = {}) {
    warehouses = jasmine.createSpy('warehouses').and.returnValue(of([] as BodegaResponse[]));
    orders = jasmine.createSpyObj<OrdenCompraService>('OrdenCompraService', ['crear', 'calcular']);
    orders.calcular.and.returnValue(EMPTY);
    orders.crear.and.returnValue(EMPTY);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: OrdenCompraService, useValue: orders },
        { provide: ScopeOptionsService, useValue: { branches: () => of(branches), warehouses } },
        {
          provide: SessionService,
          useValue: {
            branchId: () => session.active ?? null, can: () => true,
            scope: () => session.restricted ? { sucursales: { modo: 'LISTA', ids: session.restricted } } : null,
          },
        },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({}) } } },
      ],
    });
    TestBed.overrideComponent(OrdenFormPageComponent, { set: { template: '', imports: [] } });
    fixture = TestBed.createComponent(OrdenFormPageComponent);
    const component = fixture.componentInstance;
    component.form.patchValue({ proveedorId: 1, bodegaDestinoId: 1 });
    component.lines.at(0).patchValue({ productoId: 9, cantidad: 2, precioUnitario: 24 });
    return component;
  }

  it('waits for the unit before saving and sends the chosen presentation', () => {
    const component = create();
    component.save();
    expect(orders.crear).not.toHaveBeenCalled();

    component.onUnit(component.lines.at(0), box);
    component.save();
    expect(orders.crear.calls.mostRecent().args[0].lineas)
      .toEqual([{ tipoLinea: 'BIEN', productoId: 9, presentacionId: 4, cantidad: 2, precioUnitario: 24 }]);
  });

  it('sends the charges and asks the server how they split', async () => {
    const settle = async () => { fixture.detectChanges(); await new Promise(done => setTimeout(done, 500)); };
    const component = create();
    component.onUnit(component.lines.at(0), box);
    await settle();
    expect(orders.calcular).not.toHaveBeenCalled();

    component.addCharge();
    component.chargeForms.at(0).patchValue({ monto: 5 });
    component.lines.at(0).controls.descuento.setValue(2);
    await settle();
    component.save();

    const request = orders.crear.calls.mostRecent().args[0];
    expect(request.cargos).toEqual([
      { tipo: 'FLETE', monto: 5, base: 'VALOR', capitalizable: true, delProveedor: true, gravado: true },
    ]);
    expect(request.lineas[0].descuento).toBe(2);
    expect(orders.calcular).toHaveBeenCalledOnceWith(request);
  });

  it('starts on the head office and hides the selector when it is the only branch', () => {
    const component = create();

    expect(component.form.controls.sucursalId.value).toBe(1);
    expect(component.showBranch()).toBeFalse();
    expect(warehouses).toHaveBeenCalledOnceWith(1);
  });

  it('proposes the active branch', () => {
    const component = create([head, north], { active: 2 });

    expect(component.form.controls.sucursalId.value).toBe(2);
    expect(warehouses).toHaveBeenCalledOnceWith(2);
  });

  it('makes the user choose the branch without active branch nor head office', () => {
    const component = create([north], { restricted: [2] });

    expect(component.showBranch()).toBeTrue();
    expect(component.form.controls.sucursalId.hasError('required')).toBeTrue();
    expect(warehouses).not.toHaveBeenCalled();

    component.form.controls.sucursalId.setValue(2);
    expect(warehouses).toHaveBeenCalledOnceWith(2);
  });

  it('filters the warehouses by branch and empties the destination when the branch changes', () => {
    const component = create([head, north]);
    expect(component.showBranch()).toBeTrue();
    expect(warehouses).toHaveBeenCalledOnceWith(1);

    component.form.controls.sucursalId.setValue(2);

    expect(component.form.controls.bodegaDestinoId.value).toBeNull();
    expect(warehouses).toHaveBeenCalledWith(2);
  });

  it('saves without destination and puts COM-SUC-001 under the warehouse field', () => {
    const component = create([head, north]);
    component.form.controls.bodegaDestinoId.setValue(null);
    component.onUnit(component.lines.at(0), box);
    const detail = 'La bodega B-04 · Norte no pertenece a la sucursal Casa matriz';
    orders.crear.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 422, error: { codigo: 'COM-SUC-001', detail },
    })));

    component.save();

    expect(orders.crear.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ sucursalId: 1, bodegaDestinoId: null }));
    expect(component.errors.of('bodegaDestinoId')).toBe(detail);
    expect(component.saveError()).toBeNull();
  });

  it('explains an inactive branch instead of blaming the version of the order', () => {
    const component = create([head, north]);
    component.onUnit(component.lines.at(0), box);
    orders.crear.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 409, error: { detail: 'La sucursal Norte no está activa', codigo: 'COM-SUC-002' },
    })));

    component.save();

    expect(component.saveError()).toContain('La sucursal Norte no está activa. Elige otra sucursal');
  });

  it('forgets the unit when the product of the line changes', () => {
    const component = create();
    component.onUnit(component.lines.at(0), box);
    component.lines.at(0).controls.productoId.setValue(10);
    component.save();
    expect(component.lines.at(0).controls.presentacionId.value).toBeNull();
    expect(orders.crear).not.toHaveBeenCalled();
  });

  it('asks a service for its description, unit and account, and sends no product', () => {
    const component = create();
    const line = component.lines.at(0);
    line.controls.tipoLinea.setValue('SERVICIO');
    line.controls.productoId.setValue(null);
    expect(line.controls.descripcion.hasError('required')).toBeTrue();
    expect(line.controls.unidad.hasError('required')).toBeTrue();

    expect(line.controls.productoId.value).toBeNull();
    component.save();
    expect(orders.crear).not.toHaveBeenCalled();
    expect(line.controls.cuentaContable.hasError('required')).toBeTrue();

    line.patchValue({ descripcion: ' Flete ', unidad: 'Viaje', cuentaContable: '6101', gravado: false });
    component.save();

    expect(orders.crear.calls.mostRecent().args[0].lineas).toEqual([{
      tipoLinea: 'SERVICIO', descripcion: 'Flete', unidad: 'Viaje', gravado: false, cantidad: 2, precioUnitario: 24,
      cuentaContable: '6101',
    }]);
  });

  it('asks an asset for its category and lets a product repeat', () => {
    const component = create();
    component.onUnit(component.lines.at(0), box);
    component.addLine();
    const second = component.lines.at(1);
    second.patchValue({ productoId: 9, cantidad: 1, precioUnitario: 20 });
    component.onUnit(second, box);
    second.controls.tipoLinea.setValue('ACTIVO_FIJO');
    component.save();
    expect(orders.crear).not.toHaveBeenCalled();

    second.controls.categoriaActivo.setValue('EQ');
    component.save();

    const sent = orders.crear.calls.mostRecent().args[0].lineas;
    expect(sent.map(l => [l.tipoLinea, l.productoId, l.categoriaActivo]))
      .toEqual([['BIEN', 9, undefined], ['ACTIVO_FIJO', 9, 'EQ']]);
  });

  it('shows a line rule of the server under the field of that line', () => {
    const component = create();
    component.onUnit(component.lines.at(0), box);
    const detail = 'La línea 1 necesita la cuenta del gasto';
    orders.crear.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 422, error: { codigo: 'COM-LIN-003', detail, errores: [{ campo: 'lineas[0].cuentaContable', mensaje: detail }] },
    })));

    component.save();

    expect(component.errors.of('lineas.0.cuentaContable')).toBe(detail);
  });

});
