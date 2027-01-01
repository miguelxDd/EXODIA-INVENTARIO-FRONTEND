import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { PoliticaTributariaService, SessionService } from '@core/services';
import { TributariaPageComponent } from './tributaria-page.component';

describe('TributariaPageComponent', () => {
  it('shows the rate as a percentage and saves it back as a fraction with the exempt suppliers', () => {
    const saved = {
      agenteRetencion: true, tasaRetencionIva: 0.01, baseMinimaRetencion: 100, emiteSujetoExcluido: false,
      proveedoresNoRetenibles: [4], version: null,
    };
    const guardar = jasmine.createSpy('guardar').and.returnValue(of({ ...saved, version: 0 }));
    TestBed.configureTestingModule({
      providers: [
        { provide: PoliticaTributariaService, useValue: { obtener: () => of(saved), guardar } },
        { provide: SessionService, useValue: { can: () => true } },
      ],
    });
    TestBed.overrideComponent(TributariaPageComponent, {
      set: { template: '', imports: [], providers: [{ provide: MessageService, useValue: { add: () => undefined } }] },
    });
    const component = TestBed.createComponent(TributariaPageComponent).componentInstance;
    expect(component.form.controls.tasa.value).toBe(1);

    component.picked.setValue(7);
    component.remove(4);
    component.save();

    expect(guardar).toHaveBeenCalledOnceWith({ ...saved, proveedoresNoRetenibles: [7] });
  });
});
