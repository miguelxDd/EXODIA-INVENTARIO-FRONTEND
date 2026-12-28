import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { StockPageComponent } from './stock-page.component';

describe('StockPageComponent', () => {
  let http: HttpTestingController;

  function create(query: Record<string, string | string[]>): StockPageComponent {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: new BehaviorSubject(convertToParamMap(query)) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const component = TestBed.createComponent(StockPageComponent).componentInstance;
    component.ngOnInit();
    return component;
  }

  const lastList = () => http.match(r => r.url.endsWith('/stock/consolidado')).at(-1)!.request.params;
  const lastTotal = () => http.match(r => r.url.endsWith('/stock/consolidado/total')).at(-1)!.request.params;

  it('should send every warehouse and product of the address to the list and the total', () => {
    create({ bodegaId: ['1', '2'], productoId: '5' });

    const list = lastList();
    expect(list.getAll('bodegaIds')).toEqual(['1', '2']);
    expect(list.getAll('productoIds')).toEqual(['5']);
    expect(lastTotal().getAll('bodegaIds')).toEqual(['1', '2']);
  });

  it('should add each chosen product once and take it off again', () => {
    const component = create({});

    component.productoControl.setValue(5);
    component.productoControl.setValue(7);
    component.productoControl.setValue(5);
    expect(component.productIds()).toEqual([5, 7]);

    component.removeProduct(5);
    expect(lastList().getAll('productoIds')).toEqual(['7']);
  });

  it('should offer the location filter only inside one warehouse', () => {
    const component = create({ bodegaId: ['1', '2'] });

    expect(component.bodegaId()).toBeNull();
    component.bodegaControl.setValue([2]);
    component.filter();
    expect(component.bodegaId()).toBe(2);
  });
});
