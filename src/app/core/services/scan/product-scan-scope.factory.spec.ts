import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ProductoResponse } from '@core/models';
import { ProductLookup, ProductScanLookupService } from './product-scan-lookup.service';
import { ProductScanScopeFactory } from './product-scan-scope.factory';
import { ScanScopeService } from './scan-scope.service';

describe('ProductScanScopeFactory', () => {
  const product = { id: 7, sku: 'MART-16', activo: true } as ProductoResponse;
  let lookup: jasmine.SpyObj<ProductScanLookupService>;
  let scopes: ScanScopeService;
  let factory: ProductScanScopeFactory;

  function read(result: ProductLookup, onProduct = jasmine.createSpy('onProduct').and.returnValue(null)) {
    lookup.find.and.returnValue(of(result));
    let verdict: string | undefined;
    factory.create(onProduct).handle('4006381333931').subscribe(v => verdict = v);
    return { verdict, onProduct };
  }

  beforeEach(() => {
    lookup = jasmine.createSpyObj<ProductScanLookupService>('ProductScanLookupService', ['find']);
    TestBed.configureTestingModule({ providers: [{ provide: ProductScanLookupService, useValue: lookup }] });
    scopes = TestBed.inject(ScanScopeService);
    factory = TestBed.inject(ProductScanScopeFactory);
  });

  it('hands an active product to the document and shows its feedback', () => {
    const onProduct = jasmine.createSpy('onProduct').and.returnValue({ severity: 'success', text: 'Agregado' });
    const { verdict } = read({ status: 'found', product }, onProduct);
    expect(onProduct).toHaveBeenCalledWith(product, undefined);
    expect(scopes.feedback()).toEqual({ severity: 'success', text: 'Agregado' });
    expect(verdict).toBe('handled');
  });

  it('warns without calling the document when the product is inactive', () => {
    const { onProduct } = read({ status: 'inactive', product: { ...product, activo: false } });
    expect(onProduct).not.toHaveBeenCalled();
    expect(scopes.feedback()?.text).toContain('inactivo');
  });

  it('warns when the code does not exist', () => {
    const { onProduct, verdict } = read({ status: 'not-found' });
    expect(onProduct).not.toHaveBeenCalled();
    expect(scopes.feedback()?.text).toContain('4006381333931');
    expect(verdict).toBe('handled');
  });

  it('reports an error when the lookup fails', () => {
    read({ status: 'failed' });
    expect(scopes.feedback()?.severity).toBe('error');
  });
});
