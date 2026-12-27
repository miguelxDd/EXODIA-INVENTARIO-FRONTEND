import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ADMINISTRACION_UI } from '@core/constants';
import type { HistorialItem, PaginaResponse } from '@core/models';
import { EstructuraEmpresaService, UbicacionMhService, UsuarioService } from '@core/services';
import { branch, second } from '../sucursales/testing-data.spec';
import { HistorialPanelComponent, HistorialTarget } from './historial-panel.component';

const UI = ADMINISTRACION_UI.HISTORY;
const item = (changes: Partial<HistorialItem>): HistorialItem => ({
  ocurridoEn: '2026-12-27T10:00:00Z', entidad: 'SUCURSAL', entidadId: 2, entidadNombre: 'Sucursal 02', accion: 'CAMBIO',
  cambios: [{ campo: 'departamento', etiqueta: 'Departamento', nuevo: '06' }], ...changes,
});
const page = (contenido: HistorialItem[]): PaginaResponse<HistorialItem> => ({
  contenido, pagina: 0, tamanio: 20, totalElementos: contenido.length, totalPaginas: 1, primera: true, ultima: true,
});

describe('HistorialPanelComponent', () => {
  let service: jasmine.SpyObj<EstructuraEmpresaService>;
  let users: jasmine.SpyObj<UsuarioService>;

  beforeEach(() => {
    service = jasmine.createSpyObj<EstructuraEmpresaService>('EstructuraEmpresaService', ['history', 'list']);
    service.history.and.returnValue(of(page([item({ usuarioId: 4 }), item({}), item({ usuarioId: 99 })])));
    service.list.and.returnValue(of([branch(), second()]));
    users = jasmine.createSpyObj<UsuarioService>('UsuarioService', ['list']);
    users.list.and.returnValue(of([{ usuarioId: 4, empresaId: 1, usuario: 'ana', activo: true, administrador: true, modulos: [] }]));
    TestBed.configureTestingModule({
      providers: [
        { provide: EstructuraEmpresaService, useValue: service },
        { provide: UsuarioService, useValue: users },
        {
          provide: UbicacionMhService,
          useValue: { obtener: () => of({ departamentos: [{ codigo: '06', nombre: 'San Salvador' }], municipios: [], distritos: [] }) },
        },
      ],
    });
  });

  const create = (fixed: HistorialTarget | null = null) => {
    const fixture = TestBed.createComponent(HistorialPanelComponent);
    fixture.componentRef.setInput('fixed', fixed);
    fixture.detectChanges();
    return fixture;
  };

  it('should name who did each change, without ids', () => {
    const fixture = create();

    expect(fixture.componentInstance.rows().map(row => row.who)).toEqual(['ana', UI.SYSTEM, UI.UNKNOWN_USER]);
    const text = (fixture.nativeElement as HTMLElement).textContent!;
    expect(text).toContain('San Salvador');
    expect(text).not.toContain('99');
  });

  it('should still show the history when the member list fails', () => {
    users.list.and.returnValue(throwError(() => ({ status: 500 })));
    const fixture = create();

    expect(fixture.componentInstance.rows()[0].who).toBe(UI.UNKNOWN_USER);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(UI.USERS_ERROR);
  });

  it('should limit the query to the record of its card', () => {
    create({ entidad: 'PUNTO_VENTA', entidadId: 13 });

    expect(service.history.calls.mostRecent().args[0])
      .toEqual(jasmine.objectContaining({ entidad: 'PUNTO_VENTA', entidadId: 13, pagina: 0, tamanio: 20 }));
  });

  it('should filter by what, which, who and dates, from the first page', () => {
    const panel = create().componentInstance;
    panel.onPage({ first: 40 });

    panel.filters.controls.entidad.setValue('PUNTO_VENTA');
    expect(panel.whichOptions().map(option => option.label)).toContain('Caja 03 · Sucursal 02');
    panel.filters.patchValue({ entidadId: 13, usuarioId: 4, desde: new Date(2026, 11, 1), hasta: new Date(2026, 11, 2) });

    expect(service.history.calls.mostRecent().args[0]).toEqual({
      entidad: 'PUNTO_VENTA', entidadId: 13, usuarioId: 4, desde: '2026-12-01', hasta: '2026-12-02', pagina: 0, tamanio: 20,
    });
    panel.filters.controls.entidad.setValue('SUCURSAL');
    expect(panel.filters.controls.entidadId.value).toBeNull();
  });

  it('should not query an inverted range and explain the errors', () => {
    service.history.and.returnValue(throwError(() => ({ status: 403, error: {} })));
    const panel = create().componentInstance;
    expect(panel.loadError()).toBe(ADMINISTRACION_UI.COMMON.FORBIDDEN);
    service.history.calls.reset();

    panel.filters.patchValue({ desde: new Date(2026, 11, 5), hasta: new Date(2026, 11, 1) });

    expect(panel.rangeInvalid()).toBeTrue();
    expect(service.history).not.toHaveBeenCalled();
  });

  it('should show the flags as the server words them', () => {
    service.history.and.returnValue(of(page([item({
      cambios: [{ campo: 'codigosVerificados', etiqueta: 'Códigos verificados', anterior: 'No', nuevo: 'Sí' }],
    })])));

    const [change] = create().componentInstance.rows()[0].changes;

    expect([change.before, change.after]).toEqual(['No', 'Sí']);
  });

  it('should say when there is nothing to show', () => {
    service.history.and.returnValue(of(page([])));

    expect((create().nativeElement as HTMLElement).textContent).toContain(UI.EMPTY);
  });
});
