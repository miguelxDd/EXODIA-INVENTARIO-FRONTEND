import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { providePrimeNG } from 'primeng/config';
import { Subject, of } from 'rxjs';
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

    let fixtureRef: ComponentFixture<ProductoPickerComponent>;

    function picker(warehouseId: number | null, stock: [number, ProductStock][] = [], kitsAreNotStock = false,
      found: ProductoResponse[] = [PRODUCT, OTHER]) {
      TestBed.configureTestingModule({
        imports: [ProductoPickerComponent],
        providers: [
          provideNoopAnimations(),
          providePrimeNG({ theme: { preset: ExodiaPreset } }),
          { provide: ProductoService, useValue: { listar: () => of({ contenido: found }), porCodigo: () => of(PRODUCT) } },
        ],
      });
      const fixture = TestBed.createComponent(ProductoPickerComponent);
      fixtureRef = fixture;
      const source: ProductStockSource = { warehouseId, warehouseName: 'BC · Central', kitsAreNotStock, load: () => of(new Map(stock)) };
      fixture.componentRef.setInput('stock', source);
      const chosen = jasmine.createSpy('chosen');
      fixture.componentInstance.registerOnChange(chosen);
      fixture.detectChanges();
      return { component: fixture.componentInstance, chosen };
    }

    const none: ProductStock = { available: false, text: 'Sin existencias disponibles en BC · Central' };

    it('should list what has no stock last and disabled', () => {
      const { component } = picker(3, [[8, none], [9, { available: true, text: 'Disponible: 4' }]]);

      component.search({ query: '' } as AutoCompleteCompleteEvent);

      expect(component.options().map(o => [o.id, o.blocked])).toEqual([[9, false], [8, true]]);
    });

    it('should not take a scanned product without stock', () => {
      const { component, chosen } = picker(3, [[8, none]]);

      component.selectByCode('750');

      expect(chosen).not.toHaveBeenCalled();
      expect(component.scanMessage()).toContain('no tiene existencias disponibles en BC · Central');
    });

    it('should take a scanned product when the stock is unknown', () => {
      const { component, chosen } = picker(3);

      component.selectByCode('750');

      expect(chosen).toHaveBeenCalledWith(8);
    });

    it('should invalidate the chosen product when the new warehouse has none, without changing it', () => {
      const { component, chosen } = picker(3, [[8, { available: true, text: 'Disponible: 4' }]]);
      const control = new FormControl<number | null>(8);
      const values = jasmine.createSpy('values');
      control.valueChanges.subscribe(values);
      control.addValidators(c => component.validate(c));
      control.updateValueAndValidity({ emitEvent: false });
      component.selectByCode('750');
      TestBed.tick();
      expect(control.valid).toBeTrue();

      fixtureRef.componentRef.setInput('stock', { warehouseId: 4, warehouseName: 'Sur', load: () => of(new Map([[8, none]])) });
      fixtureRef.detectChanges();

      expect(control.hasError('sinExistencias')).toBeTrue();
      expect(control.touched).toBeTrue();
      expect(values).not.toHaveBeenCalled();
      expect(chosen).toHaveBeenCalledTimes(1);
    });

    it('should not offer a kit where goods are moved', () => {
      const { component } = picker(3, [], true, [{ ...PRODUCT, tipo: 'KIT' } as ProductoResponse]);

      component.search({ query: '' } as AutoCompleteCompleteEvent);

      expect(component.options()[0].blocked).toBeTrue();
      expect(component.options()[0].stock!.text).toBe('Un kit no se mueve como existencia');
    });

    it('should show the names while the stock is still coming', () => {
      const pending = new Subject<ReadonlyMap<number, ProductStock>>();
      const { component } = picker(3);
      fixtureRef.componentRef.setInput('stock', { warehouseId: 3, warehouseName: 'BC', load: () => pending });
      fixtureRef.detectChanges();

      component.search({ query: '' } as AutoCompleteCompleteEvent);
      expect(component.options().map(o => o.stock!.text)).toEqual(['Consultando existencias…', 'Consultando existencias…']);

      expect(component.options().every(o => o.blocked)).toBeTrue();

      pending.next(new Map([[8, none]]));
      expect(component.options().map(o => o.blocked)).toEqual([false, true]);
    });

    it('should leave everything selectable when the stock cannot be confirmed', () => {
      const { component } = picker(3);

      component.search({ query: '' } as AutoCompleteCompleteEvent);

      expect(component.options().map(o => [o.blocked, o.stock!.text]))
        .toEqual([[false, 'Existencias sin confirmar'], [false, 'Existencias sin confirmar']]);
    });

    const open = async () => {
      const element = fixtureRef.nativeElement as HTMLElement;
      element.querySelector<HTMLButtonElement>('p-autocomplete button.p-autocomplete-dropdown')!.click();
      await settle();
      return element.querySelector<HTMLInputElement>('input')!;
    };
    const settle = async () => {
      for (let i = 0; i < 3; i++) {
        fixtureRef.detectChanges();
        await new Promise(resolve => setTimeout(resolve, 20));
      }
    };
    const rows = () => Array.from(document.querySelectorAll<HTMLElement>('li[role="option"]'));
    const press = async (input: HTMLInputElement, code: string) => {
      input.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true }));
      await settle();
    };

    it('should announce the stock of each suggestion and mark what cannot be taken', async () => {
      picker(3, [[8, none], [9, { available: true, text: 'Disponible: 4' }]]);

      await open();

      expect(rows().map(row => [row.getAttribute('aria-label'), row.getAttribute('aria-disabled')])).toEqual([
        ['CLAV-2 · Clavos. Disponible: 4', 'false'],
        [`${LABEL}. Sin existencias disponibles en BC · Central`, 'true'],
      ]);
    });

    it('should reach with the arrows what cannot be taken and refuse it, keeping the clean label', async () => {
      const { component, chosen } = picker(3, [[8, none], [9, { available: true, text: 'Disponible: 4' }]]);
      const picked = jasmine.createSpy('picked');
      component.picked.subscribe(picked);
      const input = await open();

      await press(input, 'ArrowDown');
      await press(input, 'Enter');
      expect(chosen).toHaveBeenCalledOnceWith(9);
      expect(picked).toHaveBeenCalledTimes(1);
      expect(input.value).toBe('CLAV-2 · Clavos');

      await open();
      await press(input, 'ArrowDown');
      await press(input, 'ArrowDown');
      await press(input, 'Enter');

      expect(component.scanMessage()).toContain('SAGA-KG');
      expect(chosen).toHaveBeenCalledOnceWith(9);
      expect(picked).toHaveBeenCalledTimes(1);
      expect(input.value).toBe('CLAV-2 · Clavos');
      expect(component.control.value).toEqual(jasmine.objectContaining({ id: 9 }));
    });

    describe('with more products than a page', () => {
      const catalog = (total: number) => Array.from({ length: total }, (_, i) =>
        ({ id: i + 1, sku: `P-${i + 1}`, nombre: 'Producto', imagen: null }) as ProductoResponse);

      function search(total: number, available: (id: number) => boolean) {
        const all = catalog(total);
        const listar = jasmine.createSpy('listar').and.callFake(({ pagina, tamano }: { pagina: number; tamano: number }) =>
          of({ contenido: all.slice(pagina * tamano, (pagina + 1) * tamano), pagina, tamano, total }));
        TestBed.configureTestingModule({
          imports: [ProductoPickerComponent],
          providers: [provideNoopAnimations(), { provide: ProductoService, useValue: { listar } }],
        });
        const fixture = TestBed.createComponent(ProductoPickerComponent);
        const load = (ids: readonly number[]) => of(new Map(ids.map(id =>
          [id, { available: available(id), text: '' } as ProductStock])));
        fixture.componentRef.setInput('stock', { warehouseId: 3, warehouseName: 'BC', load });
        fixture.detectChanges();
        fixture.componentInstance.search({ query: '' } as AutoCompleteCompleteEvent);
        return { component: fixture.componentInstance, listar };
      }

      it('should look further until enough products can be taken', () => {
        const { component, listar } = search(60, id => id > 30);

        expect(listar).toHaveBeenCalledTimes(2);
        expect(component.options()[0].id).toBe(31);
        expect(component.truncated()).toBeTrue();
      });

      it('should not ask again when the first page is enough', () => {
        const { listar } = search(60, () => true);

        expect(listar).toHaveBeenCalledTimes(1);
      });

      it('should stop after a few pages and say that there is more', () => {
        const { component, listar } = search(500, () => false);

        expect(listar).toHaveBeenCalledTimes(4);
        expect(component.truncated()).toBeTrue();
      });
    });

    it('should stay closed until a warehouse is chosen', () => {
      const { component } = picker(null);

      expect(component.control.disabled).toBeTrue();
    });
  });
});
