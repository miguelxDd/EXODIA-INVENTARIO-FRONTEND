import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ConteoFisicoResponse, ContenedorStockResponse, InventoryScanResponse, ProductoResponse } from '@core/models';
import {
  ContenedorCacheService, InventoryScanService, ProductScanLookupService, SessionService,
} from '@core/services';
import { CountReading, CountScanService } from './conteo-scan.service';

describe('CountScanService', () => {
  const count = { id: 1, bodegaId: 3, lineas: [{ contenedorId: 50 }] } as ConteoFisicoResponse;
  const container = (id: number): ContenedorStockResponse => ({ contenedorId: id, codigoBarras: `C-${id}` } as ContenedorStockResponse);
  let inventory: jasmine.SpyObj<InventoryScanService>;
  let products: jasmine.SpyObj<ProductScanLookupService>;
  let containers: jasmine.SpyObj<ContenedorCacheService>;

  function read(): CountReading | undefined {
    let reading: CountReading | undefined;
    TestBed.inject(CountScanService).read('CODE', count).subscribe(r => reading = r);
    return reading;
  }

  beforeEach(() => {
    inventory = jasmine.createSpyObj<InventoryScanService>('InventoryScanService', ['read']);
    products = jasmine.createSpyObj<ProductScanLookupService>('ProductScanLookupService', ['find']);
    containers = jasmine.createSpyObj<ContenedorCacheService>('ContenedorCacheService', ['load']);
    TestBed.configureTestingModule({ providers: [
      { provide: InventoryScanService, useValue: inventory },
      { provide: ProductScanLookupService, useValue: products },
      { provide: ContenedorCacheService, useValue: containers },
      { provide: SessionService, useValue: { canReadCatalog: () => true } },
    ] });
  });

  const containerReading = (id: number, bodegaId = 3): InventoryScanResponse =>
    ({ tipo: 'CONTENEDOR', id, codigo: `C-${id}`, descripcion: '', bodegaId });

  it('counts a container read from the warehouse of the count', () => {
    inventory.read.and.returnValue(of(containerReading(60)));
    expect(read()).toEqual({ status: 'container', containerId: 60, code: 'C-60' });
  });

  it('rejects a container of another warehouse', () => {
    inventory.read.and.returnValue(of(containerReading(60, 9)));
    expect(read()?.status).toBe('other-warehouse');
  });

  it('warns when the container already has a line', () => {
    inventory.read.and.returnValue(of(containerReading(50)));
    expect(read()?.status).toBe('registered');
  });

  it('ignores inventory documents', () => {
    inventory.read.and.returnValue(of({ tipo: 'RECEPCION', id: 1, codigo: 'REC-1', descripcion: '' }));
    expect(read()?.status).toBe('unsupported');
  });

  it('counts a product that sits in a single container', () => {
    inventory.read.and.returnValue(throwError(() => ({ status: 404 })));
    products.find.and.returnValue(of({ status: 'found', product: { id: 7, sku: 'MART-16' } as ProductoResponse }));
    containers.load.and.returnValue(of([container(61)]));
    expect(read()).toEqual({ status: 'container', containerId: 61, code: 'C-61' });
    expect(containers.load).toHaveBeenCalledWith(3, 7);
  });

  it('asks for the container when the product sits in several', () => {
    inventory.read.and.returnValue(throwError(() => ({ status: 404 })));
    products.find.and.returnValue(of({ status: 'found', product: { id: 7, sku: 'MART-16' } as ProductoResponse }));
    containers.load.and.returnValue(of([container(61), container(62)]));
    expect(read()).toEqual({ status: 'many', sku: 'MART-16', total: 2 });
  });

  it('reports a product without stock in the warehouse', () => {
    inventory.read.and.returnValue(throwError(() => ({ status: 404 })));
    products.find.and.returnValue(of({ status: 'found', product: { id: 7, sku: 'MART-16' } as ProductoResponse }));
    containers.load.and.returnValue(of([]));
    expect(read()?.status).toBe('no-stock');
  });

  it('reports unsupported when neither Inventario nor Catálogo know the code', () => {
    inventory.read.and.returnValue(throwError(() => ({ status: 404 })));
    products.find.and.returnValue(of({ status: 'not-found' }));
    expect(read()?.status).toBe('unsupported');
  });

  it('reports a failure when Inventario is down', () => {
    inventory.read.and.returnValue(throwError(() => ({ status: 503 })));
    expect(read()?.status).toBe('failed');
  });
});
