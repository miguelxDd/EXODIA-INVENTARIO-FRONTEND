import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { StockService } from '@core/services';
import { AvailableStockComponent } from './available-stock.component';

describe('AvailableStockComponent', () => {
  function render(free: number, requested: number) {
    TestBed.configureTestingModule({
      providers: [{ provide: StockService, useValue: { disponiblesFEFO: () => of(free ? [{ stockCantidad: free }] : []) } }],
    });
    const fixture = TestBed.createComponent(AvailableStockComponent);
    fixture.componentRef.setInput('productId', 1);
    fixture.componentRef.setInput('warehouseId', 3);
    fixture.componentRef.setInput('requested', requested);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('should warn when more is requested than the warehouse has', () => {
    const component = render(4, 5);

    expect(component.short()).toBeTrue();
    expect(component.message()).toContain('Reduce la cantidad');
  });

  it('should say that there is nothing to take', () => {
    expect(render(0, 0).message()).toContain('no tiene existencias');
  });
});
