import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PresupuestoService } from './presupuesto.service';

describe('PresupuestoService', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] }));

  const http = () => TestBed.inject(HttpTestingController);

  it('should send the idempotency key when creating a budget', () => {
    TestBed.inject(PresupuestoService).crear({ codigo: 'P1', nombre: 'Base', ejercicio: 2027 }, 'clave').subscribe();

    const request = http().expectOne(r => r.url.endsWith('/presupuestos'));
    expect(request.request.headers.get('Idempotency-Key')).toBe('clave');
  });

  it('should carry the version number with each workflow step', () => {
    TestBed.inject(PresupuestoService).paso(7, 'rechazar', 3, 'Falta detalle').subscribe();

    const request = http().expectOne(r => r.url.endsWith('/presupuestos/versiones/7/rechazar'));
    expect(request.request.body).toEqual({ version: 3, motivo: 'Falta detalle' });
  });

  it('should omit the empty dimensions when asking what is available', () => {
    TestBed.inject(PresupuestoService).disponible({ cuenta: '6101', periodo: '2027-01', centroCostoId: null }).subscribe();

    const request = http().expectOne(r => r.url.endsWith('/disponible'));
    expect(request.request.params.has('centroCostoId')).toBeFalse();
  });
});
