import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { WarehouseSetup } from '@core/models';
import { WarehouseSetupService } from '@core/services';
import { WarehouseTypesComponent } from './warehouse-types.component';

const SETUP: WarehouseSetup = {
  version: 1, mermaExigeApartar: false, prioridadZona: 'DESEMPATE', tiposUbicacion: [],
  tiposZona: [{
    codigo: 'RESERVA', nombre: 'Reserva', nombreSistema: 'Reserva', activo: true, orden: 1, retirado: false, desactivable: true,
    efecto: '', despacha: true, reserva: true, exigeMotivo: false,
  }],
};

describe('WarehouseTypesComponent', () => {
  it('should keep the inputs bound to the form after saving', async () => {
    const saved = { ...SETUP, version: 2, tiposZona: [{ ...SETUP.tiposZona[0], nombre: 'Sobrestock' }] };
    TestBed.configureTestingModule({
      providers: [{ provide: WarehouseSetupService, useValue: { read: () => of(SETUP), save: () => of(saved) } }],
    });
    const fixture = TestBed.createComponent(WarehouseTypesComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const type = async (value: string) => {
      const input = fixture.nativeElement.querySelector('input[maxlength="60"]') as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };

    await type('Sobrestock');
    component.save();
    fixture.detectChanges();
    await type('');

    expect(component.pending()).toBeTrue();
  });
});
