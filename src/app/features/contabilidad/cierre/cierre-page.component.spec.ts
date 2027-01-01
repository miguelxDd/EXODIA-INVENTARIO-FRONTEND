import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { ContabilidadService, SessionService } from '@core/services';
import { CierrePageComponent } from './cierre-page.component';

describe('CierrePageComponent', () => {
  function create(cerradoPor: number, id = '7') {
    const api = {
      periodos: () => of([{ id: 7, numero: 3, estado: 'CERRADO', version: 4 }]),
      validarCierre: jasmine.createSpy('validarCierre').and.returnValue(of({ puntos: [], checkpoints: [] })),
      historialPeriodo: () => of([]),
      cierres: () => of([{ id: 1, cerradoPor, reabiertoEn: null }]),
      pasoPeriodo: jasmine.createSpy('pasoPeriodo').and.returnValue(of({})),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: ContabilidadService, useValue: api },
        { provide: MessageService, useValue: { add: () => undefined } },
        { provide: SessionService, useValue: { sinSegundaFirma: () => false, userId: () => 1, can: () => true } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id }), queryParamMap: convertToParamMap({ libro: '1' }) } } },
      ],
    });
    TestBed.overrideComponent(CierrePageComponent, { set: { template: '', providers: [] } });
    return { api, component: TestBed.createComponent(CierrePageComponent).componentInstance };
  }

  it('does not offer reopening to who closed the period', () => {
    expect(create(1).component.closedByMe()).toBeTrue();
  });

  it('says the period does not exist without asking anything else about it', () => {
    for (const id of ['999', 'abc']) {
      TestBed.resetTestingModule();
      const { component, api } = create(1, id);
      expect(component.missing()).withContext(id).toBeTrue();
      expect(api.validarCierre).not.toHaveBeenCalled();
    }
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
