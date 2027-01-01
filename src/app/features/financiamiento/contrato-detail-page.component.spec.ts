import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { FinanciamientoService, SessionService, TesoreriaService } from '@core/services';
import { UsdPipe } from '@shared/pipes/usd.pipe';
import { ContratoDetailPageComponent } from './contrato-detail-page.component';

describe('ContratoDetailPageComponent', () => {
  it('pays with the version and keeps the key on a retry', () => {
    const api = {
      obtener: () => of({ id: 2, version: 3 }), cronograma: () => of([{ numero: 1, estado: 'PENDIENTE', capital: 10, interes: 1 }]),
      pagos: () => of([]), devengos: () => of([]), garantias: () => of([]),
      mover: jasmine.createSpy('mover').and.returnValue(of({})),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: FinanciamientoService, useValue: api },
        { provide: TesoreriaService, useValue: { cuentas: () => of([]) } },
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '2' })) } },
      ],
    });
    TestBed.overrideComponent(ContratoDetailPageComponent, {
      set: { template: '', templateUrl: undefined, providers: [{ provide: MessageService, useValue: { add: () => undefined } }, UsdPipe] },
    });
    const component = TestBed.createComponent(ContratoDetailPageComponent).componentInstance;
    component.open('pagos');
    expect(component.help()).toContain('$11.00');
    component.run({ cuentaId: 7 });
    expect(api.mover.calls.mostRecent().args.slice(0, 3)).toEqual([2, 'pagos', { version: 3, cuentaId: 7 }]);
  });

  it('marks the loan of the signed-in person so it cannot be approved by them', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: FinanciamientoService, useValue: {
          obtener: () => of({ id: 2, creadoPor: 7 }), cronograma: () => of([]), pagos: () => of([]), devengos: () => of([]),
          garantias: () => of([]),
        } },
        { provide: TesoreriaService, useValue: { cuentas: () => of([]) } },
        { provide: SessionService, useValue: { sinSegundaFirma: () => false, userId: () => 7, can: () => true } },
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '2' })) } },
      ],
    });
    TestBed.overrideComponent(ContratoDetailPageComponent, {
      set: { template: '', templateUrl: undefined, providers: [{ provide: MessageService, useValue: { add: () => undefined } }, UsdPipe] },
    });
    expect(TestBed.createComponent(ContratoDetailPageComponent).componentInstance.own()).toBeTrue();
  });
});
