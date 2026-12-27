import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuditoriaAccesoService } from './auditoria-acceso.service';

describe('AuditoriaAccesoService', () => {
  it('should send only the chosen filters and the page', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const requests = TestBed.inject(HttpTestingController);

    TestBed.inject(AuditoriaAccesoService)
      .list({ usuarioId: 4, resultado: 'FALLO', tipo: undefined, desde: '2026-12-01', pagina: 1, tamano: 20 })
      .subscribe();

    const { request } = requests.expectOne(r => r.url.endsWith('/api/v1/accesos/auditoria'));
    expect(request.method).toBe('GET');
    expect(request.params.keys().sort()).toEqual(['desde', 'pagina', 'resultado', 'tamano', 'usuarioId']);
    expect(request.params.get('usuarioId')).toBe('4');
    requests.verify();
  });
});
