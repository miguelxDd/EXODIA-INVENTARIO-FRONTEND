import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { ContabilidadService, SessionService } from '@core/services';
import { CierrePageComponent } from './cierre-page.component';

describe('CierrePageComponent', () => {
  function create(cerradoPor: number) {
    const api = {
      periodos: () => of([{ id: 7, numero: 3, estado: 'CERRADO', version: 4 }]),
      validarCierre: () => of({ puntos: [], checkpoints: [] }),
      historialPeriodo: () => of([]),
      cierres: () => of([{ id: 1, cerradoPor, reabiertoEn: null }]),
      pasoPeriodo: jasmine.createSpy('pasoPeriodo').and.returnValue(of({})),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: ContabilidadService, useValue: api },
        { provide: MessageService, useValue: { add: () => undefined } },
        { provide: SessionService, useValue: { userId: () => 1, can: () => true } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '7' }), queryParamMap: convertToParamMap({ libro: '1' }) } } },
      ],
    });
    TestBed.overrideComponent(CierrePageComponent, { set: { template: '', providers: [] } });
    return { api, component: TestBed.createComponent(CierrePageComponent).componentInstance };
  }

  it('does not offer reopening to who closed the period', () => {
    expect(create(1).component.closedByMe()).toBeTrue();
  });

  it('requires a reason to reopen but not to close', () => {
    const { component, api } = create(2);
    component.ask('reabrir');
    component.confirm();
    expect(api.pasoPeriodo).not.toHaveBeenCalled();
    component.ask('cerrar');
    component.confirm();
    expect(api.pasoPeriodo).toHaveBeenCalledWith(7, 'cerrar', 4, null);
  });
});
