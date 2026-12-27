import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { providePrimeNG } from 'primeng/config';
import { of } from 'rxjs';
import ExodiaPreset from '../../../theme/exodia-preset';
import type { ImpresionConfig } from '@core/models';
import { ImpresionService } from '@core/services';
import { DtePrintComponent } from './dte-print.component';

const config = (impresionAutomatica: boolean): ImpresionConfig => ({
  formato: 'TICKET_80MM', copias: 2, impresionAutomatica, formatos: ['TICKET_80MM', 'CARTA'],
});

describe('DtePrintComponent', () => {
  let service: jasmine.SpyObj<ImpresionService>;

  async function create(justIssued: boolean, automatic: boolean) {
    service = jasmine.createSpyObj<ImpresionService>('ImpresionService', ['config', 'pdf']);
    service.config.and.returnValue(of(config(automatic)));
    service.pdf.and.returnValue(of(new Blob(['%PDF-1.4'])));
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(), provideNoopAnimations(), providePrimeNG({ theme: { preset: ExodiaPreset } }),
        { provide: ImpresionService, useValue: service },
      ],
    });
    const fixture = TestBed.createComponent(DtePrintComponent);
    fixture.componentRef.setInput('code', 'ABC');
    fixture.componentRef.setInput('justIssued', justIssued);
    await fixture.whenStable();
    return fixture;
  }

  it('should not ask anything until the user prints', async () => {
    await create(false, true);

    expect(service.config).not.toHaveBeenCalled();
  });

  it('should open with the paper and copies of the point of sale after invoicing', async () => {
    await create(true, true);

    expect(service.pdf).toHaveBeenCalledWith('ABC', 'TICKET_80MM', 2);
  });

  it('should stay closed after invoicing without automatic printing', async () => {
    await create(true, false);

    expect(service.pdf).not.toHaveBeenCalled();
  });
});
