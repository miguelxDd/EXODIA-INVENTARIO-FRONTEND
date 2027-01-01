import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { POLITICA_UI } from '@core/constants';
import { Exigencia, PoliticaCompras } from '@core/models';
import { CategoriaService, OrdenCompraService, SessionService } from '@core/services';
import { PoliticaPageComponent } from './politica-page.component';

const never: Exigencia = { modo: 'NUNCA', montoDesde: null, categorias: [], departamentos: [], riesgos: [] };
const saved: PoliticaCompras = {
  version: 2, perfil: 'PYME', perfilModificado: false, bodegaObligatoria: false,
  solicitud: { ...never, modo: 'SEGUN_REGLAS', montoDesde: 5000, categorias: [3] },
  cotizacion: never, homologacion: never,
  minimoOfertas: { activo: false, ofertas: 3, montoDesde: 5000 },
  fraccionamiento: { modo: 'APAGADO', dias: 30, montoLimite: 5000 },
  inspeccion: 'OPCIONAL', precompromiso: false,
  segregacion: { solicitanteNoAdjudica: true, cotizadorNoAdjudica: false, cotizadorNoAprueba: false,
    aprobadorSolicitudNoAprueba: false, version: 2 },
  presupuesto: { activo: false, politica: '/api/v1/politica', recomendado: null },
  sinAplicar: ['solicitud'],
};

describe('PoliticaPageComponent', () => {
  function create(guardarPolitica: jasmine.Spy) {
    const politica = jasmine.createSpy('politica').and.returnValue(of(saved));
    TestBed.configureTestingModule({
      providers: [
        { provide: OrdenCompraService, useValue: { politica, guardarPolitica } },
        { provide: CategoriaService, useValue: { listar: () => of([]) } },
        { provide: SessionService, useValue: { can: () => true } },
      ],
    });
    TestBed.overrideComponent(PoliticaPageComponent, {
      set: {
        template: '', imports: [],
        providers: [
          { provide: MessageService, useValue: { add: () => undefined } },
          { provide: ConfirmationService, useValue: {} },
        ],
      },
    });
    return { component: TestBed.createComponent(PoliticaPageComponent).componentInstance, politica };
  }

  it('saves the whole policy with its version and without the fields that only come back', () => {
    const save = jasmine.createSpy('save').and.returnValue(of({ ...saved, version: 3 }));
    const { component } = create(save);
    component.form.controls.bodegaObligatoria.setValue(true);

    component.save();

    const { perfil, perfilModificado, presupuesto, sinAplicar, segregacion, ...rules } = saved;
    const { version, ...toggles } = segregacion;
    expect(save).toHaveBeenCalledOnceWith({ ...rules, bodegaObligatoria: true, segregacion: toggles });
    expect(component.pending('solicitud')).toBeTrue();
  });

  it('keeps a category that Catálogo no longer lists', () => {
    const { component } = create(jasmine.createSpy('save'));

    expect(component.categories().opciones).toEqual([{ value: 3, label: POLITICA_UI.CATEGORY_UNKNOWN }]);
  });

  it('reads the policy again when someone else changed it, and shows a rejected field under it', () => {
    const save = jasmine.createSpy('save').and.returnValue(throwError(() => new HttpErrorResponse({
      status: 409, error: { codigo: 'COM-POL-001' },
    })));
    const { component, politica } = create(save);

    component.save();
    expect(component.saveError()).toBe(POLITICA_UI.CONFLICT);
    expect(politica).toHaveBeenCalledTimes(2);

    save.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 422,
      error: { codigo: 'COM-POL-003', errores: [{ campo: 'solicitud.categorias', mensaje: 'No existe' }] },
    })));
    component.save();
    expect(component.errors.of('solicitud.categorias')).toBe('No existe');
  });
});
