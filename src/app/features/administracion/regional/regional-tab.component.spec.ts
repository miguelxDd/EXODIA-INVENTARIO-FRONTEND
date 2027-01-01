import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { RegionalService, SessionService } from '@core/services';
import { RegionalTabComponent } from './regional-tab.component';

describe('RegionalTabComponent', () => {
  const settings = { moneda: 'USD', zonaHoraria: 'America/El_Salvador', idioma: 'es', formato: 'es-SV', pais: 'SV', version: 2 };
  const options = { monedas: ['USD'], zonasHorarias: ['America/El_Salvador', 'America/Guatemala'], idiomas: ['es'], formatos: ['es-SV'], paises: ['SV', 'GT'] };
  let service: jasmine.SpyObj<RegionalService>;

  const create = (admin: boolean) => {
    service = jasmine.createSpyObj<RegionalService>('RegionalService', ['current', 'options', 'update']);
    service.current.and.returnValue(of(settings));
    service.options.and.returnValue(of(options));
    service.update.and.returnValue(of({ ...settings, zonaHoraria: 'America/Guatemala', version: 3 }));
    TestBed.configureTestingModule({
      providers: [
        MessageService,
        { provide: RegionalService, useValue: service },
        { provide: SessionService, useValue: { can: () => admin, canAny: () => admin, companyName: () => 'Acme' } },
      ],
    });
    const fixture = TestBed.createComponent(RegionalTabComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  };

  it('should save the chosen values with the version it read', () => {
    const tab = create(true);
    tab.form.controls.zonaHoraria.setValue('America/Guatemala');
    tab.save();

    expect(service.update).toHaveBeenCalledOnceWith(
      { pais: 'SV', moneda: 'USD', zonaHoraria: 'America/Guatemala', idioma: 'es', formato: 'es-SV', version: 2 });
    expect(tab.form.pristine).toBeTrue();
  });

  it('should offer countries by name and send the chosen one', () => {
    const tab = create(true);
    expect(tab.fields()[0].options.map(o => o.label)).toEqual(['El Salvador', 'Guatemala']);
    tab.form.controls.pais.setValue('GT');
    tab.save();

    expect(service.update.calls.mostRecent().args[0].pais).toBe('GT');
  });

  it('should keep what was typed and explain a conflict', () => {
    const tab = create(true);
    service.update.and.returnValue(throwError(() => ({ status: 409 })));
    tab.form.controls.zonaHoraria.setValue('America/Guatemala');
    tab.save();

    expect(tab.saveError()).toContain('Otro cambio se adelantó');
    expect(tab.form.controls.zonaHoraria.value).toBe('America/Guatemala');
  });

  it('should only show the values to those who cannot change them', () => {
    const tab = create(false);
    tab.save();

    expect(tab.form.disabled).toBeTrue();
    expect(service.update).not.toHaveBeenCalled();
    expect(tab.example().amount).toContain('1,234.50');
  });
});
