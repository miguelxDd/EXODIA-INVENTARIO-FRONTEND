import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PlanificacionService } from './planificacion.service';

describe('PlanificacionService', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] }));

  const http = () => TestBed.inject(HttpTestingController);

  it('should create a new version with the idempotency key', () => {
    TestBed.inject(PlanificacionService).nuevaVersion(4, 'clave').subscribe();

    const request = http().expectOne(r => r.url.endsWith('/planificacion/escenarios/4/versiones'));
    expect(request.request.headers.get('Idempotency-Key')).toBe('clave');
  });

  it('should ask for the comparison of one month', () => {
    TestBed.inject(PlanificacionService).comparativo(9, '2027-01').subscribe();

    const request = http().expectOne(r => r.url.endsWith('/planificacion/versiones/9/comparativo'));
    expect(request.request.params.get('mes')).toBe('2027-01');
  });
});
