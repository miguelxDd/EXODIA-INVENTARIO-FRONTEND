import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ButtonModule } from 'primeng/button';
import { SessionService } from '@core/services/session.service';
import { RequiereDeshabilitarDirective, RequiereDirective } from './requiere.directive';

@Component({
  imports: [ButtonModule, RequiereDirective, RequiereDeshabilitarDirective],
  template: `
    <span *appRequiere="'ventas.venta.consultar'; else missing">permitido</span>
    <ng-template #missing><span>sin permiso</span></ng-template>
    <p-button label="Anular" appRequiereDeshabilitar="ventas.venta.consultar" requiereAyuda="Anular la venta"
      (onClick)="clicks = clicks + 1" />
  `,
})
class HostComponent {
  clicks = 0;
}

describe('appRequiere', () => {
  const allowed = signal(false);

  async function create() {
    TestBed.configureTestingModule({
      providers: [{ provide: SessionService, useValue: { canAny: () => allowed(), companyName: () => 'Demo' } }],
    });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    return { fixture, element, button: () => element.querySelector('button')! };
  }

  beforeEach(() => allowed.set(false));

  it('should show the alternative until the permission arrives', async () => {
    const { fixture, element } = await create();
    expect(element.textContent).toContain('sin permiso');
    allowed.set(true);
    await fixture.whenStable();
    expect(element.textContent).toContain('permitido');
    expect(element.textContent).not.toContain('sin permiso');
  });

  it('should keep a blocked button focusable, inert and explained', async () => {
    const { fixture, button } = await create();
    button().click();
    expect(fixture.componentInstance.clicks).toBe(0);
    expect(button().disabled).toBeFalse();
    expect(button().getAttribute('aria-disabled')).toBe('true');
    expect(button().getAttribute('aria-description')).toContain('Te falta el permiso «Consultar una venta»');
  });

  it('should release the button with the permission', async () => {
    const { fixture, button } = await create();
    allowed.set(true);
    await fixture.whenStable();
    button().click();
    expect(fixture.componentInstance.clicks).toBe(1);
    expect(button().hasAttribute('aria-disabled')).toBeFalse();
  });
});
