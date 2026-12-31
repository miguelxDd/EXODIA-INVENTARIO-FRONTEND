import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CostoService } from './costo.service';

describe('CostoService', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] }));

  const http = () => TestBed.inject(HttpTestingController);

  it('should register a landed cost with the idempotency key', () => {
    TestBed.inject(CostoService).registrar({
      tipo: 'FLETE', numero: 'F1', fecha: '2026-12-01', proveedorId: 1, proveedorNombre: 'Uno',
      importe: 10, base: 'VALOR', ordenIds: [2],
    }, 'clave').subscribe();

    expect(http().expectOne(r => r.url.endsWith('/costos-destino')).request.headers.get('Idempotency-Key')).toBe('clave');
  });

  it('should ask for profitability without branch when none is chosen', () => {
    TestBed.inject(CostoService).rentabilidad('CLIENTE', '2026-12-01', '2026-12-31', null).subscribe();

    const request = http().expectOne(r => r.url.endsWith('/rentabilidad'));
    expect(request.request.params.has('sucursalId')).toBeFalse();
    expect(request.request.params.get('agrupar')).toBe('CLIENTE');
  });
});
