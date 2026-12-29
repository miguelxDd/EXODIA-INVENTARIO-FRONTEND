import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ProductoResponse } from '@core/models';
import { ProductoService } from '../producto.service';
import { SessionService } from '../session.service';
import { CatalogCodeResolver } from './catalog-code.resolver';

describe('CatalogCodeResolver', () => {
  const product = { id: 7, sku: 'MART-16' } as ProductoResponse;

  function resolver(modules: string[]): CatalogCodeResolver {
    const session = { can: (action: string) => modules.length > 0 && (action.startsWith('catalogo.') || modules.includes(action.split('.')[0])) };
    const products = { porCodigo: jasmine.createSpy('porCodigo').and.returnValue(of(product)) };
    TestBed.configureTestingModule({
      providers: [{ provide: SessionService, useValue: session }, { provide: ProductoService, useValue: products }],
    });
    return TestBed.inject(CatalogCodeResolver);
  }

  it('opens the product stock when the session has Inventario', done => {
    resolver(['inventario']).resolve('MART-16').subscribe(destination => {
      expect(destination?.commands).toEqual(['/inventario', 'stock']);
      expect(destination?.queryParams).toEqual({ productoId: 7 });
      done();
    });
  });

  it('falls back to the Catálogo card without Inventario', done => {
    resolver(['catalogo']).resolve('MART-16').subscribe(destination => {
      expect(destination?.commands).toEqual(['/catalogo', 'productos']);
      expect(destination?.queryParams).toEqual({ texto: 'MART-16' });
      done();
    });
  });

  it('is unavailable without any module that reads the catalog', () => {
    expect(resolver([]).isAvailable()).toBeFalse();
  });
});
