import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Confirmation, ConfirmationService, MessageService } from 'primeng/api';
import { Observable, of, throwError } from 'rxjs';
import { OrigenEstablecimientoResponse } from '@core/models';
import { EmisorService, SessionService } from '@core/services';
import { EstablishmentOriginComponent } from './establishment-origin.component';

const ready: OrigenEstablecimientoResponse = { origen: 'EMISOR', puedeUsarSucursales: true, faltantes: [] };
const incomplete: OrigenEstablecimientoResponse = {
  origen: 'EMISOR', puedeUsarSucursales: false, faltantes: [{ nombre: 'Santa Ana', falta: ['distrito', 'dirección'] }],
};

describe('EstablishmentOriginComponent', () => {
  let service: jasmine.SpyObj<EmisorService>;
  let fixture: ComponentFixture<EstablishmentOriginComponent>;
  let asked: Confirmation | undefined;

  async function render(response: Observable<OrigenEstablecimientoResponse>, allowed = true) {
    service.establishmentOrigin.and.returnValue(response);
    const session = { can: () => allowed, canAny: () => allowed, companyName: () => 'Empresa Uno' };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), MessageService, { provide: EmisorService, useValue: service },
        { provide: SessionService, useValue: session }],
    });
    fixture = TestBed.createComponent(EstablishmentOriginComponent);
    fixture.componentRef.setInput('issuerId', 7);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const confirmation = fixture.debugElement.injector.get(ConfirmationService);
    spyOn(confirmation, 'confirm').and.callFake(options => { asked = options; return confirmation; });
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const toggle = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#origin-switch')!;

  beforeEach(() => {
    asked = undefined;
    service = jasmine.createSpyObj<EmisorService>('EmisorService', ['establishmentOrigin', 'setEstablishmentOrigin']);
  });

  it('should disable the switch and list what is missing by name', async () => {
    await render(of(incomplete));
    expect(toggle().disabled).toBeTrue();
    expect(text()).toContain('Santa Ana');
    expect(text()).toContain('distrito, dirección');
    expect((fixture.nativeElement as HTMLElement).querySelector('a')!.getAttribute('href'))
      .toBe('/administracion/empresa?pestana=sucursales');
  });

  it('should ask before changing and only send after accepting', async () => {
    await render(of(ready));
    service.setEstablishmentOrigin.and.returnValue(of({ ...ready, origen: 'SUCURSAL' }));
    toggle().click();
    expect(service.setEstablishmentOrigin).not.toHaveBeenCalled();
    asked!.accept!();
    expect(service.setEstablishmentOrigin).toHaveBeenCalledOnceWith(7, 'SUCURSAL');
    fixture.detectChanges();
    expect(toggle().checked).toBeTrue();
  });

  it('should keep the stored value and show the missing data on a 422', async () => {
    await render(of(ready));
    service.setEstablishmentOrigin.and.returnValue(throwError(() => ({
      userMessage: 'Falta completar en Sucursales', error: { faltantes: incomplete.faltantes },
    })));
    toggle().click();
    asked!.accept!();
    fixture.detectChanges();
    expect(toggle().checked).toBeFalse();
    expect(toggle().disabled).toBeTrue();
    expect(text()).toContain('Falta completar en Sucursales');
    expect(text()).toContain('Santa Ana');
  });

  it('should leave the switch read-only without permission to manage the issuer', async () => {
    await render(of(ready), false);
    expect(toggle().disabled).toBeTrue();
    toggle().click();
    expect(asked).toBeUndefined();
  });

  it('should offer a retry when the branches cannot be consulted', async () => {
    await render(throwError(() => ({ userMessage: 'No se pudieron consultar las sucursales' })));
    expect(text()).toContain('No se pudieron consultar las sucursales');
    expect(text()).toContain('Reintentar');
  });
});
