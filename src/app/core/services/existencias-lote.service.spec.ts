import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LotStockRow } from '@core/models';
import { ExistenciasLoteService } from './existencias-lote.service';

describe('ExistenciasLoteService', () => {
  let http: HttpTestingController;
  let service: ExistenciasLoteService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    service = TestBed.inject(ExistenciasLoteService);
  });

  afterEach(() => http.verify());

  const reply = (page: number, last: boolean) => {
    const request = http.expectOne(r => r.url.endsWith('/stock/por-lote') && r.params.get('pagina') === String(page));
    expect(request.request.params.get('tamanio')).toBe('100');
    request.flush({ datos: { lotes: { contenido: [{ loteId: page }], pagina: page, ultima: last }, totales: [] } });
  };

  it('reads every page of lots with stock', () => {
    let rows: LotStockRow[] = [];
    service.allWithStock().subscribe(result => (rows = result));

    reply(0, false);
    reply(1, true);

    expect(rows.map(r => r.loteId)).toEqual([0, 1]);
  });
});
