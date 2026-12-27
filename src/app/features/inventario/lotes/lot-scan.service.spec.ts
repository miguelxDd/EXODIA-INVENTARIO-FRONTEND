import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ScopeSheet } from '@core/models';
import { ExistenciasService } from '@core/services';
import { LotReading, LotScanService } from './lot-scan.service';

describe('LotScanService', () => {
  const read = (sheet: object): LotReading | undefined => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [{ provide: ExistenciasService, useValue: { scope: () => of(sheet as ScopeSheet) } }],
    });
    let reading: LotReading | undefined;
    TestBed.inject(LotScanService).read('X').subscribe(value => (reading = value));
    return reading;
  };

  it('takes the lot of a scanned container', () => {
    expect(read({ alcance: { tipo: 'CONTENEDOR', id: 7 }, contenedores: { contenido: [{ loteId: 3, numeroLote: 'L-1' }] } }))
      .toEqual({ kind: 'lot', loteId: 3, numeroLote: 'L-1' });
  });

  it('tells a container without lot from other places', () => {
    expect(read({ alcance: { tipo: 'CONTENEDOR', id: 7 }, contenedores: { contenido: [{}] } })).toEqual({ kind: 'no-lot' });
    expect(read({ alcance: { tipo: 'BODEGA', id: 1 }, contenedores: { contenido: [] } })).toEqual({ kind: 'other' });
  });
});
