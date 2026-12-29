import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import type { Aprovisionamiento } from '@core/models';
import { PlataformaService } from '@core/services';
import { SessionService } from '@core/services/session.service';
import { CompanyProvisioningDialogComponent } from './company-provisioning-dialog.component';

describe('CompanyProvisioningDialogComponent', () => {
  const base = { intentos: 0, actualizadoEn: '2030-01-01T00:00:00Z' };
  const state: Aprovisionamiento = {
    empresaId: 9, codigo: 'ACME', razonSocial: 'Acme', estado: 'CON_ERRORES', administrador: 'maria',
    pasos: [
      { ...base, paso: 'ADMINISTRADOR', estado: 'COMPLETO', resultado: 'ACTIVACION_PENDIENTE' },
      { ...base, paso: 'BODEGA', estado: 'FALLIDO', intentos: 5, error: 'Inventario no está disponible' },
      { ...base, paso: 'EMISOR', estado: 'MANUAL' },
    ],
  };
  let service: jasmine.SpyObj<PlataformaService>;

  function create() {
    service = jasmine.createSpyObj<PlataformaService>('PlataformaService',
      ['provisioning', 'retryStep', 'skipStep', 'activationLink']);
    service.provisioning.and.returnValue(of(state));
    service.retryStep.and.returnValue(of(state));
    service.skipStep.and.returnValue(of(state));
    service.activationLink.and.returnValue(of({ usuario: 'maria', enlace: 'http://x/activar#t=abc', venceEn: state.pasos[0].actualizadoEn }));
    TestBed.configureTestingModule({ providers: [
      { provide: PlataformaService, useValue: service },
      { provide: SessionService, useValue: { can: () => true, canAny: () => true, companyName: () => 'Exodia' } },
    ] });
    const fixture = TestBed.createComponent(CompanyProvisioningDialogComponent);
    fixture.componentRef.setInput('companyId', 9);
    fixture.componentRef.setInput('companyName', 'Acme');
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('should offer each step only what applies to it', () => {
    const [admin, warehouse, issuer] = create().rows();

    expect(admin.link).toBeTrue();
    expect(admin.retry).toBeFalse();
    expect(warehouse.retry).toBeTrue();
    expect(warehouse.detail).toBe('Inventario no está disponible');
    expect(issuer.retry).toBeFalse();
    expect(issuer.skip).toBeTrue();
  });

  it('should retry a step and require a reason to skip it', () => {
    const component = create();
    component.retry('BODEGA');
    expect(service.retryStep).toHaveBeenCalledOnceWith(9, 'BODEGA');

    component.askSkip('BODEGA');
    component.skip();
    expect(service.skipStep).not.toHaveBeenCalled();

    component.reason.setValue('Sin almacén');
    component.skip();
    expect(service.skipStep).toHaveBeenCalledOnceWith(9, 'BODEGA', 'Sin almacén');
  });

  it('should show the activation link once generated', () => {
    const component = create();
    component.generateLink();
    expect(component.link()?.enlace).toContain('/activar#t=');
  });
});
