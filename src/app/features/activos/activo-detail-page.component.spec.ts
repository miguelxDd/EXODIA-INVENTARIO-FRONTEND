import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { ActivosService, ScopeOptionsService } from '@core/services';
import { ActivoDetailPageComponent } from './activo-detail-page.component';

describe('ActivoDetailPageComponent', () => {
  it('sends the version with a command and asks the price only for a sale', () => {
    const api = {
      obtener: () => of({ id: 4, version: 7, sucursalId: null, custodio: null }),
      historial: () => of([]), depreciacionesDe: () => of([]), politica: () => of({}),
      comando: jasmine.createSpy('comando').and.returnValue(of({})),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: ActivosService, useValue: api },
        { provide: ScopeOptionsService, useValue: { branches: () => of([]) } },
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '4' })) } },
      ],
    });
    TestBed.overrideComponent(ActivoDetailPageComponent, {
      set: { template: '', providers: [{ provide: MessageService, useValue: { add: () => undefined } }] },
    });
    const component = TestBed.createComponent(ActivoDetailPageComponent).componentInstance;
    component.open('bajas');
    const price = component.fields().find(f => f.key === 'precioVenta')!;
    expect(price.when!({ tipo: 'BAJA' })).toBeFalse();
    component.run({ tipo: 'BAJA' });
    expect(api.comando).toHaveBeenCalledWith(4, 'bajas', { version: 7, tipo: 'BAJA' });
  });
});
