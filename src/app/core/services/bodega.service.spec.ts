import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { BodegaService } from './bodega.service';

describe('BodegaService', () => {
  let service: BodegaService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(BodegaService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should send the branch filter only when one is chosen', () => {
    service.listar().subscribe();
    service.listar(11).subscribe();

    http.expectOne(r => r.url.endsWith('/api/v1/bodegas') && !r.params.has('sucursalId')).flush({ datos: [] });
    http.expectOne(r => r.params.get('sucursalId') === '11').flush({ datos: [] });
  });
});
