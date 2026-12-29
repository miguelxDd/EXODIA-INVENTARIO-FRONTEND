import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import type { ContenedorStockResponse } from '@core/models';
import { ContenedorCacheService, ProductoCacheService, UnidadService, WarehouseCacheService } from '@core/services';
import { InventorySettingsService } from '@core/services/inventory-settings.service';
import type { ContainerPurpose } from '@core/utils/container-availability';
import { ContenedorPickerComponent } from './contenedor-picker.component';

const container = (id: number, extra: Partial<ContenedorStockResponse> = {}): ContenedorStockResponse => ({
  contenedorId: id, codigoBarras: `C-${id}`, productoId: 1, unidadId: 3, bodegaId: 1, estadoCodigo: 'DISPONIBLE',
  stockCantidad: 10, cantidadReservada: 0, cantidadDisponible: 10, ...extra,
});

describe('ContenedorPickerComponent', () => {
  function picker(purpose: ContainerPurpose, list: ContenedorStockResponse[]) {
    TestBed.configureTestingModule({
      imports: [ContenedorPickerComponent],
      providers: [
        provideNoopAnimations(),
        { provide: ContenedorCacheService, useValue: { load: () => of(list) } },
        { provide: ProductoCacheService, useValue: {
          entries: () => null, ensure: () => undefined, state: () => ({ status: 'ready', value: { sku: 'CLAV-2', nombre: 'Clavos' } }) } },
        { provide: WarehouseCacheService, useValue: {
          bodegaById: () => new Map([[1, { ubicacionStandbyId: 50 }]]),
          loadBodegas: () => undefined, ensureLocations: () => undefined, locationPathOf: () => undefined,
          locationOf: (id: number) => ({ id, tipoUbicacion: id === 50 ? 'STANDBY' : 'GENERAL', permitePicking: true }),
        } },
        { provide: UnidadService, useValue: { listar: () => of([{ id: 3, nombre: 'Unidad' }]) } },
        { provide: InventorySettingsService, useValue: { settings: () => of({ venderVencidos: false }) } },
      ],
    });
    const fixture = TestBed.createComponent(ContenedorPickerComponent);
    fixture.componentRef.setInput('bodegaId', 1);
    fixture.componentRef.setInput('purpose', purpose);
    const chosen = jasmine.createSpy('chosen');
    fixture.componentInstance.registerOnChange(chosen);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, chosen };
  }

  const reserved = container(1, { cantidadReservada: 10, cantidadDisponible: 0 });
  const standby = container(2, { ubicacionId: 50 });

  it('should leave the field empty after clicking what cannot be taken', async () => {
    const { fixture, chosen } = picker('transfer', [reserved]);
    const element = fixture.nativeElement as HTMLElement;
    const settle = async () => {
      fixture.detectChanges();
      await new Promise(resolve => setTimeout(resolve, 20));
      fixture.detectChanges();
    };

    element.querySelector<HTMLElement>('p-select')!.click();
    await settle();
    const row = document.querySelector<HTMLElement>('li[role="option"]')!;
    expect(row.getAttribute('aria-disabled')).toBe('true');
    row.click();
    await settle();

    expect(element.querySelector('[role="combobox"]')!.textContent).not.toContain('C-1');
    expect(element.textContent).toContain('C-1 no se eligió');
    expect(chosen).not.toHaveBeenCalled();
  });

  it('should show what is available and refuse a container with nothing left, when goods are moved', async () => {
    const { component, chosen } = picker('transfer', [reserved, container(3, { cantidadReservada: 4, cantidadDisponible: 6 })]);

    component.control.setValue(1);
    await Promise.resolve();

    expect(component.options().map(o => o.blocked)).toEqual(['sin disponible', null]);
    expect(component.options()[1].label).toContain('Disponible 6 Unidad (reservado 4)');
    expect(component.notice()).toContain('C-1 no se eligió');
    expect(component.control.value).toBeNull();
    expect(chosen).not.toHaveBeenCalled();
  });

  it('should keep the physical stock and add the reservation when adjusting', () => {
    const { component, chosen } = picker('adjust', [reserved]);

    component.control.setValue(1);

    expect(component.options()[0].label).toContain('Stock 10 Unidad (reservado 10)');
    expect(chosen).toHaveBeenCalledWith(1);
  });

  it('should refuse standby when picking and only label it when transferring', () => {
    const { component } = picker('picking', [standby]);
    expect(component.options()[0].blocked).toBe('en standby');

    TestBed.resetTestingModule();
    const transfer = picker('transfer', [standby]).component;
    expect(transfer.options()[0].blocked).toBeNull();
    expect(transfer.options()[0].label).toContain('(en standby)');
  });

  it('should refuse a state the server does not take stock from', () => {
    const { component } = picker('shrinkage', [container(1, { estadoCodigo: 'EN_STANDBY' })]);

    expect(component.options()[0].blocked).toBe('en estado En espera');
  });

  it('should refuse an expired lot only when picking', () => {
    const { component } = picker('picking', [container(1, { fechaVencimiento: '2000-01-01' })]);

    expect(component.options()[0].blocked).toBe('vencido');
  });

  it('should keep a reserved container for the order that holds the reservation', () => {
    const { component } = picker('order', [reserved]);

    expect(component.options()[0].blocked).toBeNull();
  });
});
