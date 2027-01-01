import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PLATFORM_UI } from '@core/constants/plataforma.constants';
import { PlataformaService } from '@core/services/plataforma.service';
import { SessionService } from '@core/services/session.service';
import { CompanyFilePageComponent } from './company-file-page.component';

describe('CompanyFilePageComponent', () => {
  // Configuración answers an empty list and no count when Accesos does not reply.
  it('should not claim there are no administrators when the directory could not be read', () => {
    const service = jasmine.createSpyObj<PlataformaService>('PlataformaService', ['file', 'provisioning']);
    service.file.and.returnValue(of({
      id: 6, codigo: 'QA', razonSocial: 'QA', estado: 'ACTIVA' as const, suspensionSoloLectura: false,
      plataforma: false, version: 0, administradores: [], cambiosDeEstado: [],
    }));
    service.provisioning.and.returnValue(of({ empresaId: 6, codigo: 'QA', razonSocial: 'QA', estado: 'COMPLETO', pasos: [] }));
    TestBed.configureTestingModule({ providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '6' }) } } },
      { provide: PlataformaService, useValue: service },
      { provide: SessionService, useValue: { can: () => true, canAny: () => true, companyName: () => 'Exodia' } },
    ] });
    const fixture = TestBed.createComponent(CompanyFilePageComponent);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(text).toContain(PLATFORM_UI.FILE.UNKNOWN);
    expect(text).not.toContain(PLATFORM_UI.FILE.NO_ADMINS);
  });
});
