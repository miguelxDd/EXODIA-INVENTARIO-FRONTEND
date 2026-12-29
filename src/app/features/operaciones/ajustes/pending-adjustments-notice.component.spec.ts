import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { INVENTARIO_UI } from '@core/constants';
import { AjusteService, SessionService } from '@core/services';
import { AjusteResponse, PaginaResponse } from '@core/models';
import { PendingAdjustmentsNoticeComponent } from './pending-adjustments-notice.component';

const UI = INVENTARIO_UI.AJUSTES.APPROVAL;

describe('PendingAdjustmentsNoticeComponent', () => {
  async function create(listar: AjusteService['listar']) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AjusteService, useValue: { listar } },
        { provide: SessionService, useValue: { contextKey: signal('1:') } },
      ],
    });
    const fixture = TestBed.createComponent(PendingAdjustmentsNoticeComponent);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('should count the pending adjustments', async () => {
    const element = await create(() => of({ totalElementos: 3 } as PaginaResponse<AjusteResponse>));

    expect(element.textContent).toContain(UI.COUNTER(3));
  });

  it('should say nothing without pending adjustments', async () => {
    const element = await create(() => of({ totalElementos: 0 } as PaginaResponse<AjusteResponse>));

    expect(element.textContent?.trim()).toBe('');
  });

  it('should say when the count could not be read', async () => {
    const element = await create(() => throwError(() => new Error()));

    expect(element.textContent).toContain(UI.COUNTER_ERROR);
  });
});
