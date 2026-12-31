import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ReporteService, ScopeOptionsService } from '@core/services';
import { ContabilidadService } from '@core/services/contabilidad.service';
import { ReporteFormPageComponent } from './reporte-form-page.component';

describe('ReporteFormPageComponent', () => {
  let warehouses: jasmine.Spy;

  function create() {
    warehouses = jasmine.createSpy('warehouses').and.callFake((branch: number | null) =>
      of(branch === 2 ? [{ id: 9, codigo: 'B9', nombre: 'Norte' }] : [{ id: 8, codigo: 'B8', nombre: 'Central' }]));
    const report = {
      codigo: 'existencias', nombre: 'Existencias', permitido: true, formatos: ['PDF'], modulos: [],
      parametros: [
        { nombre: 'sucursalId', tipo: 'ENTERO', obligatorio: false },
        { nombre: 'bodegaId', tipo: 'ENTERO', obligatorio: false },
      ],
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ReporteService, useValue: { catalogo: () => of([report]), solicitar: () => throwError(() => ({
          status: 400,
          error: { mensaje: 'Datos inválidos', errores: [{ campo: 'parametros[bodegaId]', mensaje: 'Fuera de alcance' }] },
        })) } },
        { provide: ScopeOptionsService, useValue: { branches: () => of([{ id: 2, nombre: 'Norte' }]), warehouses } },
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ codigo: 'existencias' })) } },
      ],
    });
    TestBed.overrideComponent(ReporteFormPageComponent, { set: { template: '', imports: [] } });
    return TestBed.createComponent(ReporteFormPageComponent).componentInstance;
  }

  it('offers the permitted branches by name', () => {
    const component = create();

    expect(component.fields()[0]).toEqual(jasmine.objectContaining({ kind: 'branch', label: 'Sucursal' }));
    expect(component.branchOptions()).toEqual([{ id: 2, label: 'Norte' }]);
    expect(warehouses).toHaveBeenCalledOnceWith(null);
  });

  it('filters the warehouses by the chosen branch and drops one of another branch', () => {
    const component = create();
    component.form.controls['bodegaId'].setValue(8);

    component.form.controls['sucursalId'].setValue(2);

    expect(warehouses.calls.mostRecent().args[0]).toBe(2);
    expect(component.warehouseOptions().map(option => option.id)).toEqual([9]);
    expect(component.form.controls['bodegaId'].value).toBeNull();
  });

  it('shows a rejected parameter under its field', () => {
    const component = create();

    component.submit();

    expect(component.rejected.of('parametros[bodegaId]')).toBe('Fuera de alcance');
    expect(component.submitError()).not.toContain('Fuera de alcance');
  });

  it('asks for the book and the month with selectors, never with numbers', () => {
    const report = {
      codigo: 'libro-iva-compras', nombre: 'Libro de compras', permitido: true, formatos: ['PDF'], modulos: [],
      parametros: [
        { nombre: 'libroId', tipo: 'ENTERO', obligatorio: false },
        { nombre: 'mes', tipo: 'ENTERO', obligatorio: true },
      ],
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ReporteService, useValue: { catalogo: () => of([report]) } },
        { provide: ScopeOptionsService, useValue: {} },
        { provide: ContabilidadService, useValue: { libros: () => of([{ id: 1, codigo: 'PRI', nombre: 'Principal' }]) } },
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ codigo: 'libro-iva-compras' })) } },
      ],
    });
    TestBed.overrideComponent(ReporteFormPageComponent, { set: { template: '', imports: [] } });
    const component = TestBed.createComponent(ReporteFormPageComponent).componentInstance;

    expect(component.fields().map(f => f.kind)).toEqual(['book', 'month']);
    expect(component.bookOptions()).toEqual([{ id: 1, label: 'PRI · Principal' }]);
  });
});
