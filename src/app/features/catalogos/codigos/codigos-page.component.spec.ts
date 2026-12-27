import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { InventorySettingsService } from '@core/services/inventory-settings.service';
import { SessionService } from '@core/services/session.service';
import { CodigosPageComponent } from './codigos-page.component';

describe('CodigosPageComponent', () => {
  it('saves the switch and puts it back when the save fails', () => {
    const service = jasmine.createSpyObj<InventorySettingsService>('InventorySettingsService', ['codeSettings', 'setQrAsLink']);
    service.codeSettings.and.returnValue(of({ qrComoEnlace: false, prefijoGs1: null }));
    service.setQrAsLink.and.returnValue(throwError(() => ({ status: 500 })));
    TestBed.configureTestingModule({ providers: [
      provideRouter([]),
      { provide: InventorySettingsService, useValue: service },
      { provide: SessionService, useValue: { isAdmin: () => false } },
    ] });
    const fixture = TestBed.createComponent(CodigosPageComponent);
    const component = fixture.componentInstance;

    component.qrAsLink.setValue(true);
    fixture.detectChanges();

    expect(service.setQrAsLink).toHaveBeenCalledOnceWith(true);
    expect(component.qrAsLink.value).toBeFalse();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Sin prefijo');
  });
});
