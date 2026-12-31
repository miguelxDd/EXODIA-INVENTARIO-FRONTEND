import { TestBed } from '@angular/core/testing';
import { EMPTY, of } from 'rxjs';
import { OrdenCompra, ProductoResponse } from '@core/models';
import {
  OrdenCompraService, ProductoService, RecepcionService, ScopeOptionsService, SessionService, UbicacionService, UnidadService,
} from '@core/services';
import { CatalogoMhService } from '@core/services';
import { RecepcionFormDialogComponent } from './recepcion-form-dialog.component';

const order = {
  id: 5, numero: 'OC-000005', proveedorId: 1, bodegaDestinoId: 1,
  lineas: [{
    id: 1, productoId: 9, presentacionId: 4, unidadNombre: 'Caja ×24', factor: 24, unidadBaseId: 2,
    cantidad: 2, cantidadBase: 48, precioUnitario: 24, precioBase: 1, cantidadRecibida: 0, recibidaBase: 0,
    saldo: 2, saldoBase: 48,
  }],
} as unknown as OrdenCompra;

describe('RecepcionFormDialogComponent', () => {
  it('receives an order in the base unit, not in the captured one', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: OrdenCompraService, useValue: { obtener: () => of(order), listar: () => EMPTY } },
        { provide: ScopeOptionsService, useValue: { warehouses: () => of([]) } },
        { provide: UnidadService, useValue: { listar: () => of([{ id: 2, codigo: 'UND', nombre: 'Unidad' }]) } },
        { provide: UbicacionService, useValue: { buscar: () => EMPTY } },
        { provide: ProductoService, useValue: { obtenerPorId: () => EMPTY } },
        { provide: RecepcionService, useValue: {} },
        { provide: CatalogoMhService, useValue: { paises: () => of([]) } },
        { provide: SessionService, useValue: { can: () => true } },
      ],
    });
    TestBed.overrideComponent(RecepcionFormDialogComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(RecepcionFormDialogComponent);
    fixture.componentRef.setInput('orderId', 5);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const line = component.lines.at(0);

    expect(line.getRawValue().unidadId).toBe(2);
    expect(line.getRawValue().cantidad).toBe(48);
    expect(line.getRawValue().precioUnitario).toBeNull();
    component.form.controls.bodegaId.setValue(1);
    line.controls.precioUnitario.setValue(99);
    expect(component['buildRequest']().lineas[0].precioUnitario).toBeUndefined();
    expect(component.balanceOf(line)).toBe(48);
    expect(component.balanceHint(line)).toContain('2 Cajas ×24 = 48 Unidades');
  });

  it('suggests the destination of the order without replacing a warehouse chosen by the user', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: OrdenCompraService, useValue: { obtener: () => of(order), listar: () => EMPTY } },
        { provide: ScopeOptionsService, useValue: { warehouses: () => of([]) } },
        { provide: UnidadService, useValue: { listar: () => of([]) } },
        { provide: UbicacionService, useValue: { buscar: () => EMPTY } },
        { provide: ProductoService, useValue: { obtenerPorId: () => EMPTY } },
        { provide: RecepcionService, useValue: {} },
        { provide: CatalogoMhService, useValue: { paises: () => of([]) } },
        { provide: SessionService, useValue: { can: () => true } },
      ],
    });
    TestBed.overrideComponent(RecepcionFormDialogComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(RecepcionFormDialogComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const warehouse = component.form.controls.bodegaId;

    component['applyOrder'](order);
    expect(warehouse.value).toBe(1);
    expect(component.destinationHint()).not.toBeNull();

    warehouse.setValue(7);
    warehouse.markAsDirty();
    component['applyOrder'](order);

    expect(warehouse.value).toBe(7);
    expect(component.destinationHint()).toBeNull();
  });

  it('adds the factor of a presentation in base units on each read', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: ScopeOptionsService, useValue: { warehouses: () => of([]) } },
        { provide: UnidadService, useValue: { listar: () => of([{ id: 2, codigo: 'UND', nombre: 'Unidad' }]) } },
        { provide: ProductoService, useValue: { obtenerPorId: () => EMPTY } },
        { provide: OrdenCompraService, useValue: {} },
        { provide: UbicacionService, useValue: {} },
        { provide: RecepcionService, useValue: {} },
        { provide: SessionService, useValue: { can: () => true } },
      ],
    });
    TestBed.overrideComponent(RecepcionFormDialogComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(RecepcionFormDialogComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const product = {
      id: 9, sku: 'CLAV-2', unidadBaseId: 2, presentacion: { id: 4, nombre: 'Caja ×24', factor: 24, activo: true },
    } as ProductoResponse;

    const first = component['addScanned'](product);
    component['addScanned'](product);
    component['addScanned']({ ...product, presentacion: undefined });

    expect(first.text).toBe('CLAV-2: +1 Caja ×24 (24 Unidades). Cantidad: 24.');
    expect(component.lines.length).toBe(1);
    expect(component.lines.at(0).getRawValue().unidadId).toBe(2);
    expect(component.lines.at(0).getRawValue().cantidad).toBe(49);
  });

  it('preloads batch, expiry and quantity of a GS1 reading and keeps each batch on its own line', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: ScopeOptionsService, useValue: { warehouses: () => of([]) } },
        { provide: UnidadService, useValue: { listar: () => of([]) } },
        { provide: ProductoService, useValue: { obtenerPorId: () => EMPTY } },
        { provide: OrdenCompraService, useValue: {} },
        { provide: UbicacionService, useValue: {} },
        { provide: RecepcionService, useValue: {} },
        { provide: SessionService, useValue: { can: () => true } },
      ],
    });
    TestBed.overrideComponent(RecepcionFormDialogComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(RecepcionFormDialogComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const product = { id: 9, sku: 'CLAV-2', unidadBaseId: 2 } as ProductoResponse;

    const first = component['addScanned'](product, { batch: 'A12', expiry: '2027-12-31', quantity: 5 });
    component['addScanned'](product, { batch: 'B7' });
    component['addScanned'](product, { batch: 'A12' });

    expect(first.text).toContain('Lote A12 · vence 31/12/2027 · cantidad 5.');
    expect(component.lines.controls.map(line => [line.controls.numeroLote.value, line.controls.cantidad.value]))
      .toEqual([['A12', 6], ['B7', 1]]);
    expect(component.lines.at(0).controls.fechaVencimiento.value).toEqual(new Date(2027, 11, 31));
  });

  it('sends the waste of a line, or asks for the suggested one only when the field is empty', () => {
    const create = jasmine.createSpy('crear').and.returnValue(EMPTY);
    TestBed.configureTestingModule({
      providers: [
        { provide: ScopeOptionsService, useValue: { warehouses: () => of([]) } },
        { provide: UnidadService, useValue: { listar: () => of([]) } },
        { provide: ProductoService, useValue: { obtenerPorId: () => EMPTY } },
        { provide: OrdenCompraService, useValue: {} },
        { provide: UbicacionService, useValue: { buscar: () => EMPTY } },
        { provide: RecepcionService, useValue: { crear: create } },
        { provide: CatalogoMhService, useValue: { paises: () => of([]) } },
        { provide: SessionService, useValue: { can: () => true } },
      ],
    });
    TestBed.overrideComponent(RecepcionFormDialogComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(RecepcionFormDialogComponent);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const data = { productoId: 9, unidadId: 2, ubicacionId: 3, cantidad: 10, aplicarMermaSugerida: true };
    component.addLine();
    component.addLine();
    component.form.controls.bodegaId.setValue(1);
    component.lines.at(0).patchValue({ ...data, cantidadMerma: 2 });
    component.lines.at(1).patchValue(data);
    component.lines.at(2).patchValue({ ...data, cantidadMerma: 0 });

    component.submit();

    const lines = create.calls.mostRecent().args[0].lineas;
    expect(lines.map((l: { cantidadMerma?: number }) => l.cantidadMerma)).toEqual([2, undefined, undefined]);
    expect(lines.map((l: { aplicarMermaSugerida?: boolean }) => l.aplicarMermaSugerida)).toEqual([undefined, true, undefined]);

    component.lines.at(0).controls.cantidad.setValue(1);
    expect(component.lines.at(0).controls.cantidadMerma.hasError('max')).toBeTrue();
  });
});
