import { TestBed } from '@angular/core/testing';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { OrdenCompraService } from '@core/services';
import { PorAprobarPageComponent } from './por-aprobar-page.component';

describe('PorAprobarPageComponent', () => {
  it('signs with the version of the list and reads it again when the order changed', () => {
    const order = { id: 4, numero: 'OC-000004', version: 2 };
    const porAprobar = jasmine.createSpy('porAprobar').and.returnValue(of([order]));
    const aprobar = jasmine.createSpy('aprobar')
      .and.returnValue(throwError(() => ({ status: 409, error: { codigo: 'COM-409' } })));
    TestBed.configureTestingModule({ providers: [{ provide: OrdenCompraService, useValue: { porAprobar, aprobar } }] });
    TestBed.overrideComponent(PorAprobarPageComponent, {
      set: {
        template: '', imports: [],
        providers: [
          { provide: ConfirmationService, useValue: { confirm: (c: { accept: () => void }) => c.accept() } },
          { provide: MessageService, useValue: { add: () => undefined } },
        ],
      },
    });
    const component = TestBed.createComponent(PorAprobarPageComponent).componentInstance;

    component.confirmApprove(order as never);

    expect(aprobar).toHaveBeenCalledOnceWith(4, 2);
    expect(porAprobar).toHaveBeenCalledTimes(2);
    expect(component.actionError()).toContain('OC-000004');
  });
});
