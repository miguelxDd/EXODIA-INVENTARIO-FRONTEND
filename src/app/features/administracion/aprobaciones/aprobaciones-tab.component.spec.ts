import { TestBed } from '@angular/core/testing';
import { ConfirmationService, MessageService, type Confirmation } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { AprobacionesService, SessionService } from '@core/services';
import { AprobacionesTabComponent } from './aprobaciones-tab.component';

describe('AprobacionesTabComponent', () => {
  const policy = { adminSistemaExentoSegundaFirma: true, version: 3 };
  let service: jasmine.SpyObj<AprobacionesService>;
  let refresh: jasmine.Spy;
  let confirmations: Confirmation[];

  const create = (editable: boolean) => {
    service = jasmine.createSpyObj<AprobacionesService>('AprobacionesService', ['current', 'update']);
    service.current.and.returnValue(of(policy));
    service.update.and.returnValue(of({ adminSistemaExentoSegundaFirma: false, version: 4 }));
    refresh = jasmine.createSpy('refresh').and.resolveTo(true);
    TestBed.configureTestingModule({
      providers: [
        MessageService,
        { provide: AprobacionesService, useValue: service },
        { provide: SessionService, useValue: { can: () => editable, canAny: () => editable, companyName: () => 'Acme', refresh } },
      ],
    });
    const fixture = TestBed.createComponent(AprobacionesTabComponent);
    fixture.detectChanges();
    confirmations = [];
    spyOn(fixture.debugElement.injector.get(ConfirmationService), 'confirm').and.callFake(function (this: ConfirmationService, asked) {
      confirmations.push(asked);
      return this;
    });
    return fixture.componentInstance;
  };

  const change = (tab: AprobacionesTabComponent) => {
    tab.form.controls.exento.setValue(false);
    tab.form.controls.exento.markAsDirty();
    tab.save();
  };

  it('should ask before saving and read the session again afterwards', () => {
    const tab = create(true);
    change(tab);

    expect(service.update).not.toHaveBeenCalled();
    expect(confirmations[0].message).toContain('necesitará que otra persona');
    confirmations[0].accept!();
    expect(service.update).toHaveBeenCalledOnceWith({ adminSistemaExentoSegundaFirma: false, version: 3 });
    expect(tab.form.pristine).toBeTrue();
    expect(refresh).toHaveBeenCalled();
  });

  it('should keep the choice and ask to reload after a conflict', () => {
    const tab = create(true);
    service.update.and.returnValue(throwError(() => ({ status: 409 })));
    change(tab);
    confirmations[0].accept!();

    expect(tab.saveError()).toContain('Recárgala');
    expect(tab.form.controls.exento.value).toBeFalse();
  });

  it('should put a rejected value under its field', () => {
    const tab = create(true);
    service.update.and.returnValue(throwError(() => ({
      status: 400, error: { errores: [{ campo: 'adminSistemaExentoSegundaFirma', mensaje: 'Es obligatorio' }] },
    })));
    change(tab);
    confirmations[0].accept!();

    expect(tab.fieldError()).toBe('Es obligatorio');
    expect(tab.saveError()).toBe('');
  });

  it('should only show the policy to those who cannot change it', () => {
    const tab = create(false);
    tab.save();

    expect(tab.form.disabled).toBeTrue();
    expect(confirmations.length).toBe(0);
  });
});
