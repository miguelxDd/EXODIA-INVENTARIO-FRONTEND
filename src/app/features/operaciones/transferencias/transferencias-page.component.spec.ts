import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { TransferenciaService, WarehouseCacheService } from '@core/services';
import { TransferenciasPageComponent } from './transferencias-page.component';

describe('TransferenciasPageComponent', () => {
  it('offers each action only to who operates its end of the transfer', () => {
    const transfer = (id: number, estadoCodigo: string) =>
      ({ id, estadoCodigo, bodegaOrigenId: 1, bodegaDestinoId: 2, lineas: [] });
    const page = { contenido: [transfer(1, 'CONFIRMADO'), transfer(2, 'EN_TRANSITO')], totalElementos: 2 };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({})), snapshot: { queryParamMap: convertToParamMap({}) } } },
        { provide: TransferenciaService, useValue: { listar: () => of(page) } },
        { provide: WarehouseCacheService, useValue: { loadBodegas: () => undefined, canOperate: (id: number) => id === 2 } },
      ],
    });
    TestBed.overrideComponent(TransferenciasPageComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(TransferenciasPageComponent);
    fixture.detectChanges();
    const [outgoing, incoming] = fixture.componentInstance.rows();

    expect([outgoing.canDispatch, outgoing.canCancel]).toEqual([false, false]);
    expect([incoming.canReceive, incoming.canCloseShort]).toEqual([true, false]);
  });
});
