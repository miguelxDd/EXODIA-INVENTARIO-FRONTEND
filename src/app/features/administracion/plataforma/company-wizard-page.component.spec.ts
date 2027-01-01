import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { PlataformaService } from '@core/services/plataforma.service';
import { RegionalService } from '@core/services/regional.service';
import { SessionService } from '@core/services/session.service';
import { CompanyWizardPageComponent } from './company-wizard-page.component';

describe('CompanyWizardPageComponent', () => {
  let service: jasmine.SpyObj<PlataformaService>;
  const source = { id: 3, codigo: 'BASE', razonSocial: 'Base', activa: true, plataforma: false, version: 1 };

  function create() {
    service = jasmine.createSpyObj<PlataformaService>('PlataformaService', ['create', 'companies', 'provisioning']);
    service.create.and.returnValue(of({ id: 9 }));
    service.companies.and.returnValue(of({
      contenido: [source], pagina: 0, tamanio: 30, totalElementos: 1, totalPaginas: 1, primera: true, ultima: true,
    }));
    service.provisioning.and.returnValue(of({ empresaId: 9, codigo: 'ACME', razonSocial: 'Acme', estado: 'COMPLETO', pasos: [] }));
    const regional = jasmine.createSpyObj<RegionalService>('RegionalService', ['options']);
    regional.options.and.returnValue(of({ monedas: ['USD'], zonasHorarias: ['America/El_Salvador'], idiomas: ['es'], formatos: ['es-SV'] }));
    TestBed.configureTestingModule({ providers: [
      provideNoopAnimations(), provideRouter([]),
      { provide: PlataformaService, useValue: service },
      { provide: RegionalService, useValue: regional },
      { provide: SessionService, useValue: { can: () => true, canAny: () => true, companyName: () => 'Exodia' } },
    ] });
    const fixture = TestBed.createComponent(CompanyWizardPageComponent);
    fixture.autoDetectChanges();
    return fixture.componentInstance;
  }

  function reach(component: CompanyWizardPageComponent): void {
    component.company.patchValue({ codigo: ' ACME ', razonSocial: 'Acme' });
    component.next();
    component.next();
    component.admin.patchValue({ usuario: 'maria', correo: '' });
    component.next();
    component.next();
  }

  it('should not leave a step with invalid data', () => {
    const component = create();

    component.next();

    expect(component.step()).toBe(0);
  });

  it('should send fiscal data, access, purchasing profile and what to copy', () => {
    const component = create();
    component.company.patchValue({ codigo: ' ACME ', razonSocial: 'Acme', giro: 'Comercio' });
    component.next();
    component.access.patchValue({ subdominio: 'Acme', origen: 3, apariencia: false });
    component.next();
    component.admin.patchValue({ usuario: 'maria', correo: '' });
    component.next();
    component.operation.patchValue({ perfilCompras: 'PYME' });
    component.next();
    expect(component.review().length).toBeGreaterThan(5);
    component.next();

    const [request, key] = service.create.calls.mostRecent().args;
    expect(request.codigo).toBe('ACME');
    expect(request.giro).toBe('Comercio');
    expect(request.subdominio).toBe('acme');
    expect(request.aprovisionamiento.perfilCompras).toBe('PYME');
    expect(request.aprovisionamiento.planCuentas).toBeTrue();
    expect(request.aprovisionamiento.copiarDe).toEqual(
      { empresaId: 3, sucursales: true, regional: true, apariencia: false, aprobaciones: true });
    // The regional settings come from the company being copied.
    expect(request.aprovisionamiento.regional).toBeUndefined();
    expect(key).toBeTruthy();
    expect(component.created()).toEqual({ id: 9, name: 'Acme' });
  });

  it('should reuse the key when the same submission is retried', () => {
    const component = create();
    reach(component);
    service.create.and.returnValue(throwError(() => ({ status: 503 })));

    component.next();
    component.next();

    const keys = service.create.calls.allArgs().map(args => args[1]);
    expect(keys[0]).toBe(keys[1]);
  });

  it('should go back to the field that the server rejects', () => {
    const component = create();
    reach(component);
    service.create.and.returnValue(throwError(() => ({ status: 409, error: { codigo: 'CFG-052' } })));

    component.next();

    expect(component.step()).toBe(1);
    expect(component.subdomainError()).toContain('subdominio');
  });
});
