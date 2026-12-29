import { SessionService } from '@core/services/session.service';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { PlataformaService } from '@core/services';
import { PlataformaEmpresasPageComponent } from './plataforma-empresas-page.component';

describe('PlataformaEmpresasPageComponent', () => {
  const company = { id: 7, codigo: 'ACME', razonSocial: 'Acme', activa: false, plataforma: false, version: 4 };
  const page = { contenido: [company], pagina: 0, tamanio: 20, totalElementos: 1, totalPaginas: 1, primera: true, ultima: true };
  let service: jasmine.SpyObj<PlataformaService>;

  const create = () => {
    service = jasmine.createSpyObj<PlataformaService>('PlataformaService', ['companies', 'reactivate']);
    service.companies.and.returnValue(of(page));
    service.reactivate.and.returnValue(of({ ...company, activa: true, version: 5 }));
    TestBed.configureTestingModule({ providers: [
      { provide: PlataformaService, useValue: service },
      { provide: SessionService, useValue: { can: () => true, canAny: () => true, companyName: () => 'Exodia' } },
    ] });
    const fixture = TestBed.createComponent(PlataformaEmpresasPageComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance };
  };

  it('should list the companies and offer to reactivate the inactive one', () => {
    const { fixture } = create();

    expect(fixture.nativeElement.textContent).toContain('Acme');
    expect(fixture.nativeElement.textContent).toContain('Dada de baja');
    expect(fixture.nativeElement.querySelector('[aria-label="Reactivar Acme"]')).not.toBeNull();
  });

  it('should ask for a reason before reactivating', () => {
    const { component } = create();
    component.open(company);
    component.form.controls.motivo.setValue('   ');
    component.reactivate();

    expect(service.reactivate).not.toHaveBeenCalled();

    component.form.controls.motivo.setValue(' Pago al día ');
    component.reactivate();

    expect(service.reactivate).toHaveBeenCalledOnceWith(7, 'Pago al día', 4);
    expect(component.selected()).toBeNull();
    expect(service.companies).toHaveBeenCalledTimes(2);
  });

  it('should reload when the company was already active', () => {
    const { component } = create();
    service.reactivate.and.returnValue(throwError(() => ({ status: 409, error: { codigo: 'CFG-047' } })));
    component.open(company);
    component.form.controls.motivo.setValue('Pago al día');
    component.reactivate();

    expect(component.selected()).toBeNull();
    expect(service.companies).toHaveBeenCalledTimes(2);
  });
});
