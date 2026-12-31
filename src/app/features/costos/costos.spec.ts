import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CostoService } from '@core/services/costo.service';
import { SessionService } from '@core/services/session.service';
import { DestinoDetailPageComponent } from './destino-detail-page.component';
import { rangeError } from './rango';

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
    estado: 'BORRADOR', capitalizado: null, variacion: null, repartos: [],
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
        { provide: SessionService, useValue: { can: () => true, canAny: () => true, companyName: () => '' } },
      ],
    });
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
