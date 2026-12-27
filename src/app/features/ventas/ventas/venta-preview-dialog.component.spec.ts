import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { providePrimeNG } from 'primeng/config';
import { of } from 'rxjs';
import { VENTAS_UI } from '@core/constants';
import { VentaService } from '@core/services';
import ExodiaPreset from '../../../theme/exodia-preset';
import { VentaPreviewDialogComponent } from './venta-preview-dialog.component';

describe('VentaPreviewDialogComponent', () => {
  let ventas: jasmine.SpyObj<VentaService>;

  async function create(canInvoice: boolean) {
    ventas = jasmine.createSpyObj<VentaService>('VentaService', ['vistaPrevia']);
    ventas.vistaPrevia.and.returnValue(of(new Blob(['%PDF-1.4'])));
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(), provideNoopAnimations(), providePrimeNG({ theme: { preset: ExodiaPreset } }),
        { provide: VentaService, useValue: ventas },
      ],
    });
    const fixture = TestBed.createComponent(VentaPreviewDialogComponent);
    fixture.componentRef.setInput('saleId', 7);
    fixture.componentRef.setInput('canInvoice', canInvoice);
    await fixture.whenStable();
    return fixture;
  }

  const invoiceButton = () => Array.from(document.body.querySelectorAll('button'))
    .find(b => b.textContent?.trim() === VENTAS_UI.DETAIL.INVOICE);

  it('should open with the paper of the point of sale', async () => {
    await create(true);

    expect(ventas.vistaPrevia).toHaveBeenCalledOnceWith(7);
  });

  it('should let a dispatched sale be invoiced from the preview', async () => {
    const fixture = await create(true);
    const invoice = jasmine.createSpy('invoice');
    fixture.componentInstance.invoice.subscribe(invoice);

    invoiceButton()!.click();

    expect(invoice).toHaveBeenCalled();
    fixture.destroy();
  });

  it('should not offer invoicing before the dispatch', async () => {
    const fixture = await create(false);

    expect(invoiceButton()).toBeUndefined();
    fixture.destroy();
  });
});
