import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { SessionService, TributacionService } from '@core/services';
import { LiquidacionDetailPageComponent } from './liquidacion-detail-page.component';

describe('LiquidacionDetailPageComponent', () => {
  function create(calculadaPor: number) {
    const api = {
      liquidacion: () => of({ id: 2, periodo: '2026-12', calculadaPor, estado: 'APROBADA', debito: 5 }),
      rectificar: jasmine.createSpy('rectificar').and.returnValue(of({ id: 3 })),
    };
    const router = { navigate: jasmine.createSpy('navigate') };
    TestBed.configureTestingModule({
      providers: [
        { provide: TributacionService, useValue: api },
        { provide: SessionService, useValue: { sinSegundaFirma: () => false, userId: () => 1 } },
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '2' })) } },
        { provide: Router, useValue: router },
      ],
    });
    TestBed.overrideComponent(LiquidacionDetailPageComponent, {
      set: { template: '', providers: [{ provide: MessageService, useValue: { add: () => undefined } }] },
    });
    return { api, router, component: TestBed.createComponent(LiquidacionDetailPageComponent).componentInstance };
  }

  it('keeps who calculated it away from approving', () => {
    expect(create(1).component.mine()).toBeTrue();
  });

  it('opens the new version after rectifying', () => {
    const { component, router } = create(9);
    component.rectify('factura tardía');
    expect(router.navigate).toHaveBeenCalledWith(['/tributacion/liquidaciones', 3]);
  });
});
