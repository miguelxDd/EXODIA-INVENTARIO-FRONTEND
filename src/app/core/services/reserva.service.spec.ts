import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ReservaService } from './reserva.service';

describe('ReservaService', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] }));

  it('should repeat the state parameter and page with the current names', () => {
    TestBed.inject(ReservaService).buscar({ estado: ['PENDIENTE', 'PARCIAL'] }).subscribe();

    const request = TestBed.inject(HttpTestingController).expectOne(r => r.url.endsWith('/reservas'));
    expect(request.request.params.getAll('estado')).toEqual(['PENDIENTE', 'PARCIAL']);
    expect(request.request.params.get('tamanio')).toBe('20');
  });
});
