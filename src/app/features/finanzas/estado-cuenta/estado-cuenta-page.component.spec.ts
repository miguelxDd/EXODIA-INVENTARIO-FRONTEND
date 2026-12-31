import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CuentaPorPagarService, SessionService, TerceroService } from '@core/services';
import { EstadoCuentaPageComponent } from './estado-cuenta-page.component';

describe('EstadoCuentaPageComponent', () => {
  function create(status: number) {
    TestBed.configureTestingModule({
      imports: [EstadoCuentaPageComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ proveedorId: '7' }) } } },
        { provide: SessionService, useValue: { can: () => true } },
        { provide: TerceroService, useValue: { obtenerPorId: () => of({ numDocumento: 'P-7', nombre: 'Proveedor Siete' }) } },
        { provide: CuentaPorPagarService, useValue: { estadoCuenta: () => throwError(() => ({ status })) } },
      ],
    });
    TestBed.overrideComponent(EstadoCuentaPageComponent, { set: { template: '' } });
    return TestBed.createComponent(EstadoCuentaPageComponent).componentInstance;
  }

  it('shows an empty statement for a supplier without documents', () => {
    const component = create(404);
    expect(component.error()).toBeFalse();
    expect(component.statement()).toEqual({ proveedorId: 7, proveedorCodigo: 'P-7', proveedorNombre: 'Proveedor Siete', saldo: 0, movimientos: [] });
  });

  it('keeps any other failure as an error', () => {
    expect(create(503).error()).toBeTrue();
  });
});
