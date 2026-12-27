import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { providePrimeNG } from 'primeng/config';
import { of, throwError } from 'rxjs';
import ExodiaPreset from '../../../../theme/exodia-preset';
import { CambioUnidadResponse, ProductoResponse } from '@core/models';
import { CambioUnidadService, SessionService } from '@core/services';
import { ProductoCambiosUnidadComponent } from './producto-cambios-unidad.component';

const CHANGE = {
  id: 'c-1', estado: 'APLICANDO_DOCUMENTOS', unidadAnteriorId: 3, unidadNuevaId: 9, factor: 2.2,
  pendienteLiberar: false, creadoEn: '2026-12-27T10:00:00Z',
};

describe('ProductoCambiosUnidadComponent', () => {
  let changes: jasmine.SpyObj<CambioUnidadService>;
  let fixture: ComponentFixture<ProductoCambiosUnidadComponent>;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  const create = (mode: 'notice' | 'history') => {
    fixture = TestBed.createComponent(ProductoCambiosUnidadComponent);
    fixture.componentRef.setInput('producto', { id: 2, tipo: 'SIMPLE', activo: true } as ProductoResponse);
    fixture.componentRef.setInput('mode', mode);
    fixture.detectChanges();
    tick();
    fixture.detectChanges();
  };

  beforeEach(() => {
    changes = jasmine.createSpyObj<CambioUnidadService>('CambioUnidadService', ['delProducto']);
    TestBed.configureTestingModule({
      imports: [ProductoCambiosUnidadComponent],
      providers: [
        provideRouter([]),
        providePrimeNG({ theme: { preset: ExodiaPreset } }),
        { provide: CambioUnidadService, useValue: changes },
        { provide: SessionService, useValue: { isAdmin: () => true, can: () => true } },
      ],
    });
  });

  it('should warn about an open change with a link to resume it', fakeAsync(() => {
    changes.delProducto.and.returnValue(of([CHANGE] as unknown as CambioUnidadResponse[]));
    create('notice');
    expect(text()).toContain('Producto en cambio de unidad');
    expect(fixture.nativeElement.querySelector('a').getAttribute('href')).toBe('/catalogo/productos/2/cambiar-unidad?cambio=c-1');
  }));

  it('should stay silent without an open change', fakeAsync(() => {
    changes.delProducto.and.returnValue(of([{ ...CHANGE, estado: 'COMPLETADO' }] as unknown as CambioUnidadResponse[]));
    create('notice');
    expect(text().trim()).toBe('');
  }));

  it('should list the changes and offer a new one', fakeAsync(() => {
    changes.delProducto.and.returnValue(of([{ ...CHANGE, estado: 'COMPLETADO' }] as unknown as CambioUnidadResponse[]));
    create('history');
    expect(text()).toContain('Completado');
    expect(text()).toContain('Cambiar unidad base');
  }));

  it('should report that the history could not be loaded', fakeAsync(() => {
    changes.delProducto.and.returnValue(throwError(() => ({ status: 500 })));
    create('history');
    expect(text()).toContain('No se pudo cargar el historial');
  }));
});
