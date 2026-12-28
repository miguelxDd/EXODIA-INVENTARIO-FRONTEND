import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ContenedorSalido, InventarioVenta, Venta } from '@core/models';
import { UbicacionService, VentaService, WarehouseCacheService } from '@core/services';
import { EquivalenciaCacheService } from '@core/services/equivalencia-cache.service';
import { VentaInventarioComponent } from './venta-inventario.component';

describe('VentaInventarioComponent', () => {
  const part: ContenedorSalido = {
    codigo: 'INV00000001', numeroLote: null, fechaVencimiento: null, ubicacion: 'A-01-01', cantidad: 1,
    ubicacionRuta: [
      { tipo: 'BODEGA', codigo: 'BC', nombre: 'Bodega Central' },
      { tipo: 'ZONA', codigo: 'Z01', nombre: 'Zona Seco' },
    ],
  };
  const inventory = {
    reservas: [], avisos: [],
    salida: [{ productoId: 1, sku: 'MART-16', nombre: 'Martillo', unidadNombre: 'Unidad', cantidad: 1, contenedores: [part] }],
  } as InventarioVenta;

  it('should show the named route Ventas sends without reading the warehouse locations', () => {
    const warehouses = jasmine.createSpyObj('WarehouseCacheService', ['loadBodegas', 'rememberLocations']);
    const locations = jasmine.createSpyObj('UbicacionService', ['buscar']);
    TestBed.configureTestingModule({
      providers: [
        { provide: VentaService, useValue: { inventario: () => of(inventory) } },
        { provide: WarehouseCacheService, useValue: warehouses },
        { provide: UbicacionService, useValue: locations },
        { provide: EquivalenciaCacheService, useValue: { ensure: () => undefined, baseName: () => '' } },
      ],
    });
    const fixture = TestBed.createComponent(VentaInventarioComponent);
    fixture.componentRef.setInput('sale', { id: 30, bodegaId: 1, estado: 'FACTURADA' } as Venta);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Bodega Central › Zona Seco');
    expect(text).toContain('A-01-01');
    expect(locations.buscar).not.toHaveBeenCalled();
  });
});
