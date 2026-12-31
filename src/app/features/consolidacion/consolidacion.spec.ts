import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ConsolidacionService } from '@core/services/consolidacion.service';
import { SessionService } from '@core/services/session.service';
import { cuadra, descripcionLegible } from './eliminaciones';
import { ConsolidadoSectionComponent } from './consolidado-section.component';
import { GruposPageComponent } from './grupos-page.component';
import { provideRouter } from '@angular/router';

const members = [
  { empresaId: 1, nombre: 'Matriz', porcentaje: 100, metodo: 'INTEGRAL' as const },
  { empresaId: 2, nombre: 'Filial', porcentaje: 80, metodo: 'INTEGRAL' as const },
];

describe('eliminations', () => {
  it('should name the companies of an automatic elimination', () => {
    expect(descripcionLegible('Intercompañía 1 - 2 · saldos', members)).toBe('Intercompañía Matriz - Filial · saldos');
    expect(descripcionLegible('Ajuste de inversión', members)).toBe('Ajuste de inversión');
  });

  it('should require a balanced entry above zero', () => {
    expect(cuadra([{ debe: 0.1, haber: 0 }, { debe: 0.2, haber: 0 }, { debe: 0, haber: 0.3 }])).toBeTrue();
    expect(cuadra([{ debe: 0, haber: 0 }])).toBeFalse();
    expect(cuadra([{ debe: 5, haber: 0 }, { debe: 0, haber: 4 }])).toBeFalse();
  });
});

describe('ConsolidacionService', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] }));

  it('should create a manual elimination with the idempotency key', () => {
    TestBed.inject(ConsolidacionService).crearEliminacion(3, { periodo: '2027-01', descripcion: 'x', lineas: [] }, 'clave').subscribe();

    const request = TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/consolidacion/grupos/3/eliminaciones'));
    expect(request.request.headers.get('Idempotency-Key')).toBe('clave');
  });
});

describe('ConsolidadoSectionComponent', () => {
  it('should ask again when the period changes', () => {
    const api = jasmine.createSpyObj<ConsolidacionService>('ConsolidacionService', ['consolidado']);
    api.consolidado.and.returnValue(of({ pendientes: [], miembros: [], lineas: [], totales: {}, publicable: false }) as unknown as
      ReturnType<ConsolidacionService['consolidado']>);
    TestBed.configureTestingModule({
      providers: [{ provide: ConsolidacionService, useValue: api }, { provide: SessionService, useValue: { can: () => true, canAny: () => true } }],
    });
    const fixture = TestBed.createComponent(ConsolidadoSectionComponent);
    fixture.componentRef.setInput('group', { id: 5, miembros: [] });
    fixture.componentRef.setInput('period', '2027-01');
    fixture.detectChanges();
    fixture.componentRef.setInput('period', '2027-02');
    fixture.detectChanges();

    expect(api.consolidado.calls.allArgs()).toEqual([[5, '2027-01'], [5, '2027-02']]);
  });
});

describe('GruposPageComponent', () => {
  it('should show a rejected field under it and keep the rest for the banner', () => {
    const api = jasmine.createSpyObj<ConsolidacionService>('ConsolidacionService', ['listar', 'crear']);
    api.listar.and.returnValue(of([]) as ReturnType<ConsolidacionService['listar']>);
    api.crear.and.returnValue(throwError(() => ({
      status: 400, error: { mensaje: 'Datos inválidos', errores: [{ campo: 'codigo', mensaje: 'Ya existe' }] },
    })));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]), { provide: ConsolidacionService, useValue: api },
        { provide: SessionService, useValue: { can: () => true, canAny: () => true } },
      ],
    });
    const page = TestBed.createComponent(GruposPageComponent).componentInstance;

    page.form.patchValue({ codigo: 'G1', nombre: 'Grupo' });
    page.save();

    expect(page.saving.of('codigo')).toBe('Ya existe');
    expect(page.saving.error()).not.toContain('Ya existe');
  });
});
