import { TestBed } from '@angular/core/testing';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';
import { ContabilidadService, SessionService } from '@core/services';
import { UsuarioNombreService } from '@core/services/usuario-nombre.service';
import { BandejaPageComponent } from './bandeja-page.component';

describe('BandejaPageComponent', () => {
  function create(api: object) {
    TestBed.configureTestingModule({ providers: [{ provide: ContabilidadService, useValue: api }, { provide: SessionService, useValue: { can: () => false, canAny: () => false, userId: () => 1 } }, { provide: UsuarioNombreService, useValue: {} }] });
    TestBed.overrideComponent(BandejaPageComponent, { set: { template: '', providers: [{ provide: MessageService, useValue: { add: () => undefined } }] } });
    return TestBed.createComponent(BandejaPageComponent).componentInstance;
  }

  it('lists the blocked facts first and reprocesses the open one', () => {
    const hechos = jasmine.createSpy('hechos').and.returnValue(of({ contenido: [], total: 0 }));
    const reprocesarHecho = jasmine.createSpy('reprocesarHecho').and.returnValue(of({ estado: 'CONTABILIZADA' }));
    const component = create({ hechos, reprocesarHecho });
    component.open({ id: 7, responsableId: null } as never);
    component.reprocess();
    expect(hechos.calls.first().args[0].estado).toBe('BLOQUEADA');
    expect(reprocesarHecho).toHaveBeenCalledWith(7, null);
  });
});
