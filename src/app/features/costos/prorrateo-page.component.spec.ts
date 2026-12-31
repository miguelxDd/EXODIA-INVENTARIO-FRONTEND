import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { CostoService } from '@core/services/costo.service';
import { SessionService } from '@core/services/session.service';
import { ProrrateoPageComponent } from './prorrateo-page.component';

describe('ProrrateoPageComponent', () => {
  const settings = { base: 'VALOR' as const, porTipo: { FLETE: 'CANTIDAD' as const }, basesDisponibles: ['VALOR' as const, 'CANTIDAD' as const] };
  let api: jasmine.SpyObj<CostoService>;
  let allowed: boolean;

  beforeEach(() => {
    allowed = true;
    api = jasmine.createSpyObj<CostoService>('CostoService', ['configuracionReparto', 'configurarReparto']);
    api.configuracionReparto.and.returnValue(of(settings));
    api.configurarReparto.and.returnValue(of(settings));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CostoService, useValue: api },
        { provide: SessionService, useValue: { can: () => allowed, canAny: () => allowed } },
      ],
    });
  });

  const create = () => {
    const fixture = TestBed.createComponent(ProrrateoPageComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  it('should replace the whole setting, sending only the types with their own base', () => {
    const component = create();
    component.form.controls.porTipo.controls.SEGURO.setValue('CANTIDAD');

    component.save();

    expect(api.configurarReparto).toHaveBeenCalledOnceWith({ base: 'VALOR', porTipo: { FLETE: 'CANTIDAD', SEGURO: 'CANTIDAD' } });
  });

  it('should stay read only without the permission', () => {
    allowed = false;
    const component = create();

    component.save();

    expect(component.form.disabled).toBeTrue();
    expect(api.configurarReparto).not.toHaveBeenCalled();
  });
});
