import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Partida } from '@core/models';
import { ContabilidadService, SessionService } from '@core/services';
import { PartidaDetailPageComponent } from './partida-detail-page.component';

const entry = (estado: string, creadoPor: number, extra: object = {}) =>
  ({ cabecera: { id: 5, estado, tipo: 'DIARIO', version: 2 }, creadoPor, historial: [], revertidaPor: null, ...extra }) as unknown as Partida;

describe('PartidaDetailPageComponent', () => {
  function create(partida: Partida, exempt = false) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '5' })) } },
        { provide: SessionService, useValue: { userId: () => 1, sinSegundaFirma: () => exempt } },
        { provide: ContabilidadService, useValue: { partida: () => of(partida) } },
      ],
    });
    TestBed.overrideComponent(PartidaDetailPageComponent, { set: { template: '' } });
    return TestBed.createComponent(PartidaDetailPageComponent).componentInstance;
  }

  it('does not let the author approve their own entry', () => {
    const page = create(entry('PENDIENTE_APROBACION', 1));
    expect(page.can().approve).toBeFalse();
    expect(page.can().ownApproval).toBeTrue();
  });

  it('does not let who sent it approve it either', () => {
    const page = create(entry('PENDIENTE_APROBACION', 9, { historial: [{ accion: 'SOLICITAR_APROBACION', usuarioId: 1 }] }));
    expect(page.can().approve).toBeFalse();
  });

  it('lets an exempt administrator approve and reverse their own entry', () => {
    const pending = create(entry('PENDIENTE_APROBACION', 1), true);
    expect(pending.can().approve).toBeTrue();
    expect(pending.can().ownApproval).toBeFalse();
    TestBed.resetTestingModule();
    expect(create(entry('CONTABILIZADA', 1), true).can().reverse).toBeTrue();
  });

  it('offers approval to another person', () => {
    expect(create(entry('PENDIENTE_APROBACION', 9)).can().approve).toBeTrue();
  });

  it('reverses only a posted entry that is not yet reversed', () => {
    expect(create(entry('CONTABILIZADA', 9, { revertidaPor: 8 })).can().reverse).toBeFalse();
  });
});
