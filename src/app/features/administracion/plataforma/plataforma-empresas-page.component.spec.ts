import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { SessionService } from '@core/services/session.service';
import { PlataformaService } from '@core/services/plataforma.service';
import { PlataformaEmpresasPageComponent } from './plataforma-empresas-page.component';

describe('PlataformaEmpresasPageComponent', () => {
  const company = {
    id: 7, codigo: 'ACME', razonSocial: 'Acme', activa: false, plataforma: false, version: 4,
    estado: 'BAJA' as const, subdominio: 'acme',
  };
  const page = { contenido: [company], pagina: 0, tamanio: 20, totalElementos: 1, totalPaginas: 1, primera: true, ultima: true };

  function create() {
    const service = jasmine.createSpyObj<PlataformaService>('PlataformaService', ['companies']);
    service.companies.and.returnValue(of(page));
    TestBed.configureTestingModule({ providers: [
      provideRouter([]),
      { provide: PlataformaService, useValue: service },
      { provide: SessionService, useValue: { can: () => true, canAny: () => true, companyName: () => 'Exodia' } },
    ] });
    const fixture = TestBed.createComponent(PlataformaEmpresasPageComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, service };
  }

  it('should list the companies with their state, subdomain and a link to their file', () => {
    const { fixture } = create();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.textContent).toContain('De baja');
    expect(root.textContent).toContain('acme');
    expect(root.querySelector('[aria-label="Ver la ficha de Acme"]')).not.toBeNull();
  });

  it('should filter by state from the first page', () => {
    const { component, service } = create();

    component.state.setValue('SUSPENDIDA');

    expect(service.companies).toHaveBeenCalledWith('', 0, 20, 'SUSPENDIDA');
  });
});
