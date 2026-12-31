import { TestBed } from '@angular/core/testing';
import { ConfiguracionVentas } from '@core/models';
import { PromocionService, SessionService } from '@core/services';
import { of } from 'rxjs';
import { ConfiguracionVentasPageComponent } from './configuracion-ventas-page.component';

describe('ConfiguracionVentasPageComponent', () => {
  it('clears the minimum margin with a negative value', () => {
    const config = { numeracion: 'EMPRESA', descuentoMaximo: null, puedeAutorizar: true, diasReserva: 7, margenMinimo: 10 } as ConfiguracionVentas;
    const ventas = jasmine.createSpyObj<PromocionService>('PromocionService', ['configuracion', 'guardarConfiguracion']);
    ventas.configuracion.and.returnValue(of(config));
    ventas.guardarConfiguracion.and.returnValue(of(config));
    TestBed.configureTestingModule({
      providers: [{ provide: PromocionService, useValue: ventas }, { provide: SessionService, useValue: { can: () => true } }],
    });
    TestBed.overrideComponent(ConfiguracionVentasPageComponent, { set: { template: '', imports: [] } });
    const component = TestBed.createComponent(ConfiguracionVentasPageComponent).componentInstance;

    component.form.controls.margenMinimo.setValue(null);
    component.save();
    expect(ventas.guardarConfiguracion).toHaveBeenCalledWith(jasmine.objectContaining({ margenMinimo: -1, diasReserva: 7 }));
  });
});
