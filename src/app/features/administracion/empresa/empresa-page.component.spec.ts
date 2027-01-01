import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { SessionService } from '@core/services';
import { EmpresaPageComponent } from './empresa-page.component';

describe('EmpresaPageComponent', () => {
  const create = (modules: string[], admin: boolean, asked: Record<string, string> = {}) => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: SessionService,
          useValue: {
            can: (m: string) => modules.includes(m.split('.')[0]) && (m !== 'configuracion.historial.consultar' || admin),
            canAny: () => modules.includes('configuracion'),
          },
        },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(asked) } } },
      ],
    });
    // Without change detection the tabs, and their data, are not rendered.
    return TestBed.createComponent(EmpresaPageComponent).componentInstance;
  };
  const values = (page: EmpresaPageComponent) => page.tabs().map(tab => tab.value);

  it('should show every tab to an administrator with the module', () => {
    expect(values(create(['configuracion'], true))).toEqual(['identidad', 'sucursales', 'regional', 'aprobaciones', 'historial']);
  });

  it('should hide the history from those who are not administrators', () => {
    expect(values(create(['configuracion'], false))).toEqual(['identidad', 'sucursales', 'regional', 'aprobaciones']);
  });

  it('should leave only what any session reads without the module', () => {
    const page = create(['ventas'], true, { pestana: 'historial' });

    expect(values(page)).toEqual(['regional', 'aprobaciones']);
    expect(page.tab()).toBe('regional');
  });

  it('should keep the identity rendered after leaving it', () => {
    const page = create(['configuracion'], false);
    page.select('sucursales');

    expect(page.identityOpened()).toBeTrue();
  });
});
