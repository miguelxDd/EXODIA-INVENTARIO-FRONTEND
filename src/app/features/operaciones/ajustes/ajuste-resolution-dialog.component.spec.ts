import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { INVENTARIO_UI } from '@core/constants';
import { AjusteResponse } from '@core/models';
import { AjusteService } from '@core/services';
import { AjusteResolutionDialogComponent, ResolutionOutcome } from './ajuste-resolution-dialog.component';

const UI = INVENTARIO_UI.AJUSTES.APPROVAL;
const AJUSTE = { id: 3, numeroAjuste: 'AJ-3', version: 0 } as AjusteResponse;

describe('AjusteResolutionDialogComponent', () => {
  const service = jasmine.createSpyObj<AjusteService>('AjusteService', ['aprobar', 'rechazar']);

  function open(action: 'approve' | 'reject') {
    TestBed.configureTestingModule({ providers: [{ provide: AjusteService, useValue: service }] });
    const fixture = TestBed.createComponent(AjusteResolutionDialogComponent);
    const component = fixture.componentInstance;
    const outcomes: ResolutionOutcome[] = [];
    component.finished.subscribe(outcome => outcomes.push(outcome));
    component.request.set({ ajuste: AJUSTE, action });
    fixture.detectChanges();
    return { component, outcomes };
  }

  beforeEach(() => {
    service.aprobar.calls.reset();
    service.rechazar.calls.reset();
  });

  it('should not reject without a reason', () => {
    const { component } = open('reject');

    component.form.controls.motivo.setValue('   ');
    component.submit();

    expect(service.rechazar).not.toHaveBeenCalled();
  });

  it('should reject with the version and the trimmed reason', () => {
    service.rechazar.and.returnValue(of(AJUSTE));
    const { component, outcomes } = open('reject');

    component.form.controls.motivo.setValue('  Mal contado ');
    component.submit();

    expect(service.rechazar).toHaveBeenCalledOnceWith(3, 0, 'Mal contado');
    expect(outcomes[0].text).toBe(UI.REJECTED('AJ-3'));
  });

  for (const [code, text] of [['INV-048', UI.OWN_ERROR], ['INV-053', UI.RESOLVED_ERROR], ['INV-008', UI.STALE_ERROR]]) {
    it(`should close and ask to read again on ${code}`, () => {
      service.aprobar.and.returnValue(throwError(() => ({ status: 409, codigoError: code })));
      const { component, outcomes } = open('approve');

      component.submit();

      expect(component.request()).toBeNull();
      expect(outcomes).toEqual([{ ajuste: null, text }]);
    });
  }

  it('should show why the container no longer admits the exit', () => {
    service.aprobar.and.returnValue(throwError(() => ({ status: 409, codigoError: 'INV-054', userMessage: 'Sin stock' })));
    const { component, outcomes } = open('approve');

    component.submit();

    expect(outcomes[0].text).toBe(UI.NOT_APPLICABLE('Sin stock.'));
  });

  it('should stay open on other failures', () => {
    service.aprobar.and.returnValue(throwError(() => ({ status: 500 })));
    const { component } = open('approve');

    component.submit();

    expect(component.request()).not.toBeNull();
    expect(component.error()).toBe(UI.APPROVE_ERROR);
  });
});
