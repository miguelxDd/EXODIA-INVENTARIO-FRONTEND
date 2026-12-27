import { TestBed } from '@angular/core/testing';
import { EMPTY, of } from 'rxjs';
import { OrdenCompra, ProductoResponse } from '@core/models';
import {
  BodegaService, OrdenCompraService, ProductoService, RecepcionService, SessionService, UbicacionService, UnidadService,
  WarehouseCacheService,
} from '@core/services';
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
        { provide: BodegaService, useValue: { listar: () => of([]) } },
        { provide: UnidadService, useValue: { listar: () => of([{ id: 2, codigo: 'UND', nombre: 'Unidad' }]) } },
        { provide: UbicacionService, useValue: { listarPorBodega: () => EMPTY } },
        { provide: ProductoService, useValue: { obtenerPorId: () => EMPTY } },
        { provide: RecepcionService, useValue: {} },
        { provide: WarehouseCacheService, useValue: { loadBodegas: () => undefined, ensureLocations: () => undefined } },
        { provide: SessionService, useValue: { canReadCatalog: () => true } },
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
    expect(line.getRawValue().precioUnitario).toBe(1);
    expect(component.balanceOf(line)).toBe(48);
    expect(component.balanceHint(line)).toContain('2 Caja ×24 = 48 Unidad');
  });

  it('adds the factor of a presentation in base units on each read', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: BodegaService, useValue: { listar: () => of([]) } },
        { provide: UnidadService, useValue: { listar: () => of([{ id: 2, codigo: 'UND', nombre: 'Unidad' }]) } },
        { provide: ProductoService, useValue: { obtenerPorId: () => EMPTY } },
        { provide: OrdenCompraService, useValue: {} },
        { provide: UbicacionService, useValue: {} },
        { provide: RecepcionService, useValue: {} },
        { provide: WarehouseCacheService, useValue: {} },
        { provide: SessionService, useValue: { canReadCatalog: () => true } },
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

    expect(first.text).toBe('CLAV-2: +1 Caja ×24 (24 Unidad). Cantidad: 24.');
    expect(component.lines.length).toBe(1);
    expect(component.lines.at(0).getRawValue().unidadId).toBe(2);
    expect(component.lines.at(0).getRawValue().cantidad).toBe(49);
  });
});
