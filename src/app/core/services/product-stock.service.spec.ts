import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ExistenciaProducto, ProductStock } from '@core/models';
import { ProductStockService } from './product-stock.service';
import { StockService } from './stock.service';
import { UnidadService } from './unidad.service';
import { VentaService } from './venta.service';

describe('ProductStockService', () => {
  let ventas: jasmine.SpyObj<VentaService>;
  let stock: jasmine.SpyObj<StockService>;
  let service: ProductStockService;

  beforeEach(() => {
    ventas = jasmine.createSpyObj<VentaService>('VentaService', ['existencias']);
    stock = jasmine.createSpyObj<StockService>('StockService', ['disponiblePorProducto']);
    TestBed.configureTestingModule({
      providers: [
        { provide: VentaService, useValue: ventas },
        { provide: StockService, useValue: stock },
        { provide: UnidadService, useValue: { listar: () => of([{ id: 2, nombre: 'Unidad' }, { id: 5, nombre: 'Caja' }]) } },
      ],
    });
    service = TestBed.inject(ProductStockService);
  });

  const read = (source: ReturnType<ProductStockService['forSale']>, ids: number[]) => {
    let found: ReadonlyMap<number, ProductStock> = new Map();
    source.load(ids).subscribe(result => found = result);
    return found;
  };

  const row = (productoId: number, existencias: number | null, kit = false): ExistenciaProducto =>
    ({ productoId, existencias, unidadNombre: kit ? null : 'Unidad', kit });

  it('describes what a sale can take from the warehouse', () => {
    ventas.existencias.and.returnValue(of([row(1, 4), row(2, 0), row(3, 6, true), row(4, null)]));

    const found = read(service.forSale(3, 'BC · Central'), [1, 2, 3, 4]);

    expect(found.get(1)).toEqual({ available: true, text: 'Disponible: 4 Unidad' });
    expect(found.get(2)).toEqual({ available: false, text: 'Sin existencias disponibles en BC · Central' });
    expect(found.get(3)!.text).toBe('Se pueden armar: 6');
    expect(found.get(4)!.available).toBeNull();
  });

  it('leaves every product unknown when the query fails', () => {
    ventas.existencias.and.returnValue(throwError(() => new Error()));

    expect(read(service.forSale(3, 'BC'), [1]).size).toBe(0);
  });

  it('asks nothing without a warehouse', () => {
    read(service.forSale(null, ''), [1]);

    expect(ventas.existencias).not.toHaveBeenCalled();
  });

  it('asks Inventory once for every product and lists what each unit holds', () => {
    stock.disponiblePorProducto.and.returnValue(of([
      { productoId: 1, unidadId: 2, disponible: 5 }, { productoId: 1, unidadId: 5, disponible: 1 },
    ]));

    const found = read(service.forInventory(3, 'BC'), [1, 2]);

    expect(stock.disponiblePorProducto).toHaveBeenCalledOnceWith(3, [1, 2]);
    expect(found.get(1)).toEqual({ available: true, text: 'Disponible: 5 Unidad · 1 Caja' });
    expect(found.get(2)!.available).toBeFalse();
  });
});
