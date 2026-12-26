import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ProductoResponse } from '@core/models';
import { ProductoService } from '../producto.service';
import { ProductScanLookupService } from './product-scan-lookup.service';

describe('ProductScanLookupService', () => {
  function lookup(response: unknown) {
    const products = { porCodigo: jasmine.createSpy('porCodigo').and.returnValue(response) };
    TestBed.configureTestingModule({ providers: [{ provide: ProductoService, useValue: products }] });
    let result: unknown;
    TestBed.inject(ProductScanLookupService).find(' 4006381333931 ').subscribe(r => result = r);
    return { result, products };
  }

  it('finds an active product by its trimmed code', () => {
    const product = { id: 1, activo: true } as ProductoResponse;
    const { result, products } = lookup(of(product));
    expect(products.porCodigo).toHaveBeenCalledWith('4006381333931');
    expect(result).toEqual({ status: 'found', product });
  });

  it('flags an inactive product', () => {
    const product = { id: 1, activo: false } as ProductoResponse;
    expect(lookup(of(product)).result).toEqual({ status: 'inactive', product });
  });

  it('maps 404 to not-found', () => {
    expect(lookup(throwError(() => ({ status: 404 }))).result).toEqual({ status: 'not-found' });
  });

  it('maps other errors to failed', () => {
    expect(lookup(throwError(() => ({ status: 503 }))).result).toEqual({ status: 'failed' });
  });
});
