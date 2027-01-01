import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CostoService } from '@core/services/costo.service';
import { SessionService } from '@core/services/session.service';
import { DestinoDetailPageComponent } from './destino-detail-page.component';
import { rangeError } from './rango';
import { DestinoPageComponent } from './destino-page.component';

describe('profitability range', () => {
  it('should accept up to 92 days and reject more or an inverted range', () => {
    expect(rangeError(new Date(2026, 0, 1), new Date(2026, 3, 3))).toBeNull();
    expect(rangeError(new Date(2026, 0, 1), new Date(2026, 3, 4))).not.toBeNull();
    expect(rangeError(new Date(2026, 1, 1), new Date(2026, 0, 1))).not.toBeNull();
    expect(rangeError(null, new Date())).not.toBeNull();
  });
});

describe('DestinoDetailPageComponent', () => {
  const document = {
    id: 3, tipo: 'FLETE', numero: 'F1', fecha: '2026-12-01', proveedorNombre: 'Uno', importe: 10, base: 'VALOR',
    estado: 'BORRADOR', capitalizado: null, variacion: null, repartos: [], creadoPor: 1, puedeAprobar: false,
  };
  let api: jasmine.SpyObj<CostoService>;

  beforeEach(() => {
    api = jasmine.createSpyObj<CostoService>('CostoService', ['obtener', 'aplicar']);
    api.obtener.and.returnValue(of(document) as ReturnType<CostoService['obtener']>);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '3' }) } } },
        { provide: CostoService, useValue: api },
        { provide: SessionService, useValue: { sinSegundaFirma: () => false, can: () => true, canAny: () => true, companyName: () => '' } },
      ],
    });
  });

  it('should offer applying only when the API allows it', () => {
    const fixture = TestBed.createComponent(DestinoDetailPageComponent);
    fixture.detectChanges();
    const text = () => (fixture.nativeElement as HTMLElement).textContent;
    expect(text()).not.toContain('Aplicar');

    api.obtener.and.returnValue(of({ ...document, puedeAprobar: true }) as ReturnType<CostoService['obtener']>);
    fixture.componentInstance.load();
    fixture.detectChanges();

    expect(text()).toContain('Aplicar');
  });

  it('should explain the rejection and reread the document when applying fails', () => {
    api.aplicar.and.returnValue(throwError(() => ({
      status: 403, error: { codigo: 'COS-DES-002', mensaje: 'Lo aplica alguien distinto de quien lo registró' },
    })));
    const fixture = TestBed.createComponent(DestinoDetailPageComponent);
    fixture.detectChanges();
    fixture.componentInstance.confirming.set('aplicar');

    fixture.componentInstance.confirm();

    expect(fixture.componentInstance.actionError()).toContain('COS-DES-002');
    expect(api.obtener).toHaveBeenCalledTimes(2);
  });
});

describe('DestinoPageComponent', () => {
  it('should ask the server for the chosen page', () => {
    const api = jasmine.createSpyObj<CostoService>('CostoService', ['listar']);
    api.listar.and.returnValue(of({ contenido: [], pagina: 0, tamano: 20, total: 45 }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]), { provide: CostoService, useValue: api },
        { provide: SessionService, useValue: { sinSegundaFirma: () => false, can: () => true, canAny: () => true } },
      ],
    });
    const page = TestBed.createComponent(DestinoPageComponent).componentInstance;

    page.go(20);

    expect(page.total()).toBe(45);
    expect(api.listar.calls.mostRecent().args).toEqual([1, 20]);
  });
});
