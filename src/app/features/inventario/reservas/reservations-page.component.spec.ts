import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { of } from 'rxjs';
import { ReservaService, SessionService, WarehouseCacheService } from '@core/services';
import { ReservationsPageComponent } from './reservations-page.component';

describe('ReservationsPageComponent', () => {
  function create(query: Record<string, string> = {}) {
    const service = jasmine.createSpyObj<ReservaService>('ReservaService', ['buscar', 'porContenedor', 'liberar']);
    service.buscar.and.returnValue(of({ contenido: [], totalElementos: 0 }) as never);
    service.porContenedor.and.returnValue(of([]));
    service.liberar.and.returnValue(of({}) as never);
    TestBed.configureTestingModule({
      providers: [
        { provide: ReservaService, useValue: service },
        { provide: SessionService, useValue: { can: () => false } },
        { provide: WarehouseCacheService, useValue: { loadBodegas: () => undefined, bodegaOptions: signal([]) } },
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: of(convertToParamMap(query)), snapshot: { queryParamMap: convertToParamMap(query) } },
        },
      ],
    });
    TestBed.overrideComponent(ReservationsPageComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(ReservationsPageComponent);
    return { service, component: fixture.componentInstance, confirmation: fixture.debugElement.injector.get(ConfirmationService) };
  }

  it('should ask only for the open reservations at first', () => {
    const { service } = create();

    expect(service.buscar.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ estado: ['PENDIENTE', 'PARCIAL'] }));
  });

  it('should list one container when the address names it', () => {
    const { service } = create({ contenedorId: '7' });

    expect(service.porContenedor).toHaveBeenCalledWith(7);
    expect(service.buscar).not.toHaveBeenCalled();
  });

  it('should release only after confirming', () => {
    const { service, component, confirmation } = create();
    const ask = spyOn(confirmation, 'confirm');

    component.askRelease({ id: 3 } as never);
    expect(service.liberar).not.toHaveBeenCalled();
    ask.calls.mostRecent().args[0].accept!();

    expect(service.liberar).toHaveBeenCalledWith(3);
  });
});
