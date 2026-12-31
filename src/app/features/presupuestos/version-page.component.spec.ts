import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { PresupuestoService } from '@core/services/presupuesto.service';
import { ReferenciaContableService } from '@core/services/referencia-contable.service';
import { ScopeOptionsService } from '@core/services/scope-options.service';
import { SessionService } from '@core/services/session.service';
import { VersionPageComponent } from './version-page.component';

describe('VersionPageComponent', () => {
  const version = {
    id: 5, presupuestoId: 1, ejercicio: 2027, numero: 1, estado: 'BORRADOR', nota: null, version: 2, total: 10,
    lineas: [{ cuenta: '6101', periodo: '2027-01', centroCostoId: null, proyectoId: null, sucursalId: null, importe: 10 }],
  };
  let paso: jasmine.Spy;

  function create(actions: string[], estado = 'BORRADOR') {
    paso = jasmine.createSpy().and.returnValue(of(version));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '5' }) } } },
        {
          provide: PresupuestoService,
          useValue: { version: () => of({ ...version, estado }), obtener: () => of({ codigo: 'P1', nombre: 'Base' }), paso },
        },
        { provide: ReferenciaContableService, useValue: { cuentas: () => of([]), centrosCosto: () => of([]), proyectos: () => of([]) } },
        { provide: ScopeOptionsService, useValue: { branches: () => of([]) } },
        {
          provide: SessionService,
          useValue: { can: (a: string) => actions.includes(a), canAny: (...a: string[]) => a.some(x => actions.includes(x)), companyName: () => '' },
        },
      ],
    });
    const fixture = TestBed.createComponent(VersionPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('should offer the grid editor only to whoever prepares a draft', () => {
    expect(create(['presupuestos.presupuesto.preparar']).componentInstance.editable()).toBeTrue();
  });

  it('should keep the grid read only outside the draft state', () => {
    const fixture = create(['presupuestos.presupuesto.preparar'], 'VIGENTE');

    expect(fixture.componentInstance.rows.disabled).toBeTrue();
  });

  it('should reload when another person changed the version', () => {
    const fixture = create(['presupuestos.presupuesto.preparar']);
    paso.and.returnValue(throwError(() => ({ status: 409, error: { mensaje: 'Versión desactualizada' } })));
    const load = spyOn(fixture.componentInstance, 'load');

    fixture.componentInstance.move('enviar');

    expect(load).toHaveBeenCalled();
    expect(fixture.componentInstance.actionError()).toContain('Versión desactualizada');
  });
});
