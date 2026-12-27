import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { InventoryScanResponse, ProductoResponse, ScanDestination } from '@core/models';
import { ProductoService } from '../producto.service';
import { SessionService } from '../session.service';
import { Gs1ScanResolver } from './gs1-scan.resolver';
import { InventoryScanService } from './inventory-scan.service';
import { provideScanResolvers } from './scan-resolvers.provider';
import { SCAN_RESOLVERS } from './scan-resolver';

describe('Gs1ScanResolver', () => {
  let inventory: jasmine.SpyObj<InventoryScanService>;
  let products: jasmine.SpyObj<ProductoService>;
  let modules: string[];

  beforeEach(() => {
    modules = ['inventario', 'catalogo'];
    inventory = jasmine.createSpyObj<InventoryScanService>('InventoryScanService', ['read']);
    products = jasmine.createSpyObj<ProductoService>('ProductoService', ['porCodigo']);
    inventory.read.and.returnValue(of({ tipo: 'CONTENEDOR', id: 4, codigo: 'C-4', descripcion: '' } as InventoryScanResponse));
    products.porCodigo.and.returnValue(of({ id: 9, sku: 'CLAV-2' } as ProductoResponse));
    TestBed.configureTestingModule({ providers: [
      provideScanResolvers(),
      { provide: InventoryScanService, useValue: inventory },
      { provide: ProductoService, useValue: products },
      {
        provide: SessionService,
        useValue: { can: (m: string) => modules.includes(m), canReadCatalog: () => modules.includes('catalogo') },
      },
    ] });
  });

  function resolve(code: string): ScanDestination | null | undefined {
    let destination: ScanDestination | null | undefined;
    TestBed.inject(Gs1ScanResolver).resolve(code).subscribe(d => destination = d);
    return destination;
  }

  it('goes first in the chain', () => {
    expect(TestBed.inject(SCAN_RESOLVERS)[0]).toBe(TestBed.inject(Gs1ScanResolver));
  });

  it('opens the container of an SSCC through Inventario', () => {
    expect(resolve('(00)106141411234567897')?.queryParams).toEqual({ codigoBarras: 'C-4' });
    expect(inventory.read).toHaveBeenCalledOnceWith('(00)106141411234567897');
  });

  it('asks Inventario for a GTIN, which may name an existing lot or only the product', () => {
    inventory.read.and.returnValue(of({ tipo: 'PRODUCTO', id: 9, productoId: 9, codigo: '', descripcion: '' } as InventoryScanResponse));
    const destination = resolve('(01)07501234567893(10)A12');
    expect(destination?.queryParams).toEqual({ productoId: 9 });
    expect(destination?.data).toEqual({ batch: 'A12' });
    expect(products.porCodigo).not.toHaveBeenCalled();
  });

  it('looks a GTIN up in Catálogo without Inventario, carrying batch, expiry and quantity', () => {
    modules = ['catalogo'];
    const destination = resolve('(01)07501234567893(17)271231(30)5(10)A12');
    expect(products.porCodigo).toHaveBeenCalledOnceWith('07501234567893');
    expect(destination?.queryParams).toEqual({ texto: 'CLAV-2' });
    expect(destination?.data).toEqual({ batch: 'A12', expiry: '2027-12-31', quantity: 5 });
    expect(destination?.label).toContain('Lote A12 · vence 31/12/2027 · cantidad 5');
  });

  it('passes on anything that is not GS1', () => {
    expect(resolve('PROD-0001')).toBeNull();
    expect(products.porCodigo).not.toHaveBeenCalled();
    expect(inventory.read).not.toHaveBeenCalled();
  });

  it('does not ask a service the session cannot use', () => {
    modules = ['compras'];
    expect(resolve('(00)106141411234567897')).toBeNull();
    expect(inventory.read).not.toHaveBeenCalled();
  });
});
