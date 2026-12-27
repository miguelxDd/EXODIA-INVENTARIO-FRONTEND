import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ConteoFisicoResponse, ContenedorStockResponse, InventoryScanResponse, ProductoResponse } from '@core/models';
import {
  ContenedorCacheService, InventoryScanService, ProductScanLookupService, SessionService, UnidadService,
} from '@core/services';
import { CountReading, CountScanService } from './conteo-scan.service';

describe('CountScanService', () => {
  const count = { id: 1, bodegaId: 3, lineas: [{ contenedorId: 50, cantidadContada: 2 }, { contenedorId: 62 }] } as ConteoFisicoResponse;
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
      { provide: UnidadService, useValue: { listar: () => of([{ id: 2, nombre: 'Unidad' }]) } },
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

  it('counts a preloaded line that has no quantity yet', () => {
    inventory.read.and.returnValue(of(containerReading(62)));
    expect(read()?.status).toBe('container');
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

  const box = {
    id: 7, sku: 'MART-16', unidadBaseId: 2, presentacion: { id: 4, nombre: 'Caja ×24', factor: 24, activo: true },
  } as ProductoResponse;
  const readBox = (containerUnit: number): CountReading | undefined => {
    inventory.read.and.returnValue(throwError(() => ({ status: 404 })));
    products.find.and.returnValue(of({ status: 'found', product: box }));
    containers.load.and.returnValue(of([{ ...container(61), unidadId: containerUnit }]));
    return read();
  };

  it('counts the factor of a presentation when the container is in the base unit', () => {
    expect(readBox(2)).toEqual({
      status: 'container', containerId: 61, code: 'C-61', presentation: { name: 'Caja ×24', factor: 24, unit: 'Unidad' },
    });
  });

  it('does not convert a presentation into a container kept in another unit', () => {
    expect(readBox(8)).toEqual({ status: 'other-unit', code: 'C-61', presentation: 'Caja ×24' });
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

  it('counts the container of the batch in a GS1 reading, with its quantity', () => {
    products.find.and.returnValue(of({ status: 'found', product: { id: 9, sku: 'A', unidadBaseId: 2 } as ProductoResponse }));
    containers.load.and.returnValue(of([
      { ...container(60), unidadId: 2, numeroLote: 'A11' }, { ...container(61), unidadId: 2, numeroLote: 'A12' },
    ]));
    let reading: CountReading | undefined;
    TestBed.inject(CountScanService).read('(01)07501234567893(30)5(10)A12', count).subscribe(r => reading = r);
    expect(reading).toEqual(jasmine.objectContaining({
      status: 'container', containerId: 61, presentation: { factor: 5, unit: 'Unidad' },
    }));
    expect(inventory.read).not.toHaveBeenCalled();
  });

  it('says when no container holds the batch read', () => {
    products.find.and.returnValue(of({ status: 'found', product: { id: 9, sku: 'A' } as ProductoResponse }));
    containers.load.and.returnValue(of([{ ...container(60), numeroLote: 'A11' }]));
    let reading: CountReading | undefined;
    TestBed.inject(CountScanService).read('(01)07501234567893(10)A12', count).subscribe(r => reading = r);
    expect(reading).toEqual({ status: 'no-batch', sku: 'A', batch: 'A12' });
  });
});
