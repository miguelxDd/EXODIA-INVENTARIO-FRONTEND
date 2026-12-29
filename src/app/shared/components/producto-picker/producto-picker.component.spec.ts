import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { providePrimeNG } from 'primeng/config';
import { of } from 'rxjs';
import ExodiaPreset from '../../../theme/exodia-preset';
import type { ProductStock, ProductStockSource, ProductoResponse } from '@core/models';
import { ProductoService } from '@core/services';
import { ProductoPickerComponent } from './producto-picker.component';
import type { AutoCompleteCompleteEvent } from 'primeng/autocomplete';

const PRODUCT = { id: 8, sku: 'SAGA-KG', nombre: 'Saga grava en sacos de cincuenta kilogramos', imagen: null } as ProductoResponse;
const LABEL = 'SAGA-KG · Saga grava en sacos de cincuenta kilogramos';

@Component({
  imports: [ReactiveFormsModule, ProductoPickerComponent],
  template: `<div [style.width.px]="width()"><app-producto-picker [formControl]="control" inputId="prod" /></div>`,
})
class HostComponent {
  readonly width = signal(600);
  readonly control = new FormControl<number | null>(PRODUCT.id);
}

describe('ProductoPickerComponent', () => {
  function render(width: number) {
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideNoopAnimations(),
        providePrimeNG({ theme: { preset: ExodiaPreset } }),
        { provide: ProductoService, useValue: { obtenerPorId: () => of(PRODUCT), listar: () => of(null), porCodigo: () => of(PRODUCT) } },
      ],
    });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.width.set(width);
    fixture.detectChanges();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    return {
      input: host.querySelector<HTMLInputElement>('#prod')!,
      picker: host.querySelector<HTMLElement>('.picker')!,
      thumb: host.querySelector<HTMLElement>('.picker-thumb')!,
    };
  }

  it('should keep the full name in the field and announce it when the text does not fit', () => {
    const { input, picker } = render(600);

    expect(input.value).toBe(LABEL);
    expect(picker.getAttribute('title')).toBe(LABEL);
    expect(getComputedStyle(input).textOverflow).toBe('ellipsis');
  });

  it('should show the thumbnail of the chosen product when there is room', () => {
    const { thumb } = render(600);

    expect(getComputedStyle(thumb).display).not.toBe('none');
  });

  it('should hide the thumbnail in a narrow filter so the name keeps its space', () => {
    const { thumb } = render(240);

    expect(getComputedStyle(thumb).display).toBe('none');
  });

  describe('when goods have to leave a warehouse', () => {
    const OTHER = { id: 9, sku: 'CLAV-2', nombre: 'Clavos', imagen: null } as ProductoResponse;

    function picker(warehouseId: number | null, stock: [number, ProductStock][] = []) {
      TestBed.configureTestingModule({
        imports: [ProductoPickerComponent],
        providers: [
          provideNoopAnimations(),
          providePrimeNG({ theme: { preset: ExodiaPreset } }),
          { provide: ProductoService, useValue: { listar: () => of({ contenido: [PRODUCT, OTHER] }), porCodigo: () => of(PRODUCT) } },
        ],
      });
      const fixture = TestBed.createComponent(ProductoPickerComponent);
      const source: ProductStockSource = { warehouseId, warehouseName: 'BC · Central', load: () => of(new Map(stock)) };
      fixture.componentRef.setInput('stock', source);
      const chosen = jasmine.createSpy('chosen');
      fixture.componentInstance.registerOnChange(chosen);
      fixture.detectChanges();
      return { component: fixture.componentInstance, chosen };
    }

    const none: ProductStock = { available: false, text: 'Sin existencias en BC · Central' };

    it('should list what has no stock last and disabled', () => {
      const { component } = picker(3, [[8, none], [9, { available: true, text: 'Disponible: 4' }]]);

      component.search({ query: '' } as AutoCompleteCompleteEvent);

      expect(component.options().map(o => [o.id, o.disabled])).toEqual([[9, false], [8, true]]);
    });

    it('should not take a scanned product without stock', () => {
      const { component, chosen } = picker(3, [[8, none]]);

      component.selectByCode('750');

      expect(chosen).not.toHaveBeenCalled();
      expect(component.scanMessage()).toContain('no tiene existencias en BC · Central');
    });

    it('should take a scanned product when the stock is unknown', () => {
      const { component, chosen } = picker(3);

      component.selectByCode('750');

      expect(chosen).toHaveBeenCalledWith(8);
    });

    it('should stay closed until a warehouse is chosen', () => {
      const { component } = picker(null);

      expect(component.control.disabled).toBeTrue();
    });
  });
});
