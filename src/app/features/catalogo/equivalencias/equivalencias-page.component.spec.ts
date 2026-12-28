import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { CATALOGO_UI } from '@core/constants';
import { SessionService } from '@core/services';
import { EquivalenciasPageComponent } from './equivalencias-page.component';

describe('EquivalenciasPageComponent import', () => {
  let http: HttpTestingController;
  let component: EquivalenciasPageComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [EquivalenciasPageComponent],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]), provideNoopAnimations(),
        { provide: SessionService, useValue: { isAdmin: () => true } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    component = TestBed.createComponent(EquivalenciasPageComponent).componentInstance;
  });

  const flush = (url: string, datos: unknown) =>
    http.match(r => r.url.endsWith(url)).forEach(r => r.flush({ exito: true, datos }));

  it('should say there was nothing to bring', () => {
    component.importRules();
    flush('/equivalencias-unidad/importacion-inventario', { importadas: [], conservadas: 0, conflictos: [] });
    expect(component.summary()).toBe(CATALOGO_UI.EQUIVALENCES.IMPORT_NONE(0));
    expect(component.conflicts()).toEqual([]);
  });

  it('should name the product and units of each conflict instead of its id', () => {
    component.importRules();
    flush('/equivalencias-unidad/importacion-inventario',
      { importadas: [], conservadas: 1, conflictos: [{ id: 33, motivo: 'Motivo' }] });
    flush('/conversiones-unidad', [{ id: 33, productoId: 5, unidadOrigenId: 1, unidadOrigenCodigo: 'CJ',
      unidadDestinoId: 2, unidadDestinoCodigo: 'UND' }]);
    flush('/unidades', []);
    flush('/productos/5', { id: 5, sku: 'CLAV-2', nombre: 'Clavos' });
    expect(component.conflicts()[0].rule).toBe('CLAV-2 · Clavos: CJ a UND');
    expect(component.conflicts()[0].reason).toBe('Motivo');
  });
});
