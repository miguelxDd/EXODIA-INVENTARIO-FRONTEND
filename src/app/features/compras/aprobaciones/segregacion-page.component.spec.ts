import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { SEGREGACION_UI } from '@core/constants';
import { OrdenCompraService } from '@core/services';
import { SegregacionPageComponent } from './segregacion-page.component';

const saved = { solicitanteNoAdjudica: true, cotizadorNoAdjudica: false, cotizadorNoAprueba: true,
  aprobadorSolicitudNoAprueba: false, version: 2 };

describe('SegregacionPageComponent', () => {
  function create(guardarSegregacion: jasmine.Spy) {
    const segregacion = jasmine.createSpy('segregacion').and.returnValue(of(saved));
    TestBed.configureTestingModule({
      providers: [{ provide: OrdenCompraService, useValue: { segregacion, guardarSegregacion } }],
    });
    TestBed.overrideComponent(SegregacionPageComponent, {
      set: { template: '', imports: [], providers: [{ provide: MessageService, useValue: { add: () => undefined } }] },
    });
    return { component: TestBed.createComponent(SegregacionPageComponent).componentInstance, segregacion };
  }

  it('saves the switches with the version it read', () => {
    const guardar = jasmine.createSpy('guardar').and.returnValue(of({ ...saved, version: 3 }));
    const { component } = create(guardar);
    component.form.controls.cotizadorNoAdjudica.setValue(true);

    component.save();

    expect(guardar).toHaveBeenCalledOnceWith({ ...saved, cotizadorNoAdjudica: true });
  });

  it('reads the policy again when someone else changed it', () => {
    const { component, segregacion } = create(jasmine.createSpy('guardar')
      .and.returnValue(throwError(() => ({ status: 409 }))));

    component.save();

    expect(component.saveError()).toBe(SEGREGACION_UI.CONFLICT);
    expect(segregacion).toHaveBeenCalledTimes(2);
  });
});
