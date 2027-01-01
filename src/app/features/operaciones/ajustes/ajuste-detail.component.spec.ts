import { TestBed } from '@angular/core/testing';
import { INVENTARIO_UI } from '@core/constants';
import { AjusteResponse } from '@core/models';
import { ContenedorCacheService, ProductoCacheService, SessionService, UsuarioNombreService } from '@core/services';
import { AjusteDetailComponent } from './ajuste-detail.component';

const UI = INVENTARIO_UI.AJUSTES.APPROVAL;
const AJUSTE = {
  id: 1, numeroAjuste: 'AJ-1', estado: 'PENDIENTE', solicitadoPor: 7,
  lineas: [{ id: 1, contenedorId: 4, codigoBarras: 'INV1', cantidadAnterior: 10, cantidadNueva: 8, cantidadAjuste: -2 }],
} as AjusteResponse;

describe('AjusteDetailComponent', () => {
  async function create(userId: number, approves = true, exempt = false) {
    TestBed.configureTestingModule({
      providers: [
        { provide: SessionService, useValue: { userId: () => userId, sinSegundaFirma: () => exempt, canAny: () => approves, can: () => false, companyName: () => 'Demo' } },
        { provide: ContenedorCacheService, useValue: { ensure: () => undefined, state: () => ({ status: 'ready', value: { productoId: 2 } }) } },
        { provide: ProductoCacheService, useValue: { ensure: () => undefined, state: () => ({ status: 'ready', value: { sku: 'CLAV-2', nombre: 'Clavos' } }) } },
        { provide: UsuarioNombreService, useValue: { ensure: () => undefined, nameOf: () => 'Ana' } },
      ],
    });
    const fixture = TestBed.createComponent(AjusteDetailComponent);
    fixture.componentRef.setInput('ajuste', AJUSTE);
    fixture.componentRef.setInput('units', new Map());
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    return { element, buttons: () => [...element.querySelectorAll('button')] };
  }

  it('should name the product and leave another user free to resolve', async () => {
    const { element, buttons } = await create(8);

    expect(element.textContent).toContain('CLAV-2 · Clavos');
    expect(buttons().some(b => b.hasAttribute('aria-disabled'))).toBeFalse();
  });

  it('should hide approve and reject without the permission', async () => {
    const { element, buttons } = await create(8, false);

    expect(buttons().length).toBe(0);
    expect(element.textContent).toContain(UI.WAITING);
  });

  it('should let an exempt administrator resolve their own request', async () => {
    const { element, buttons } = await create(7, true, true);

    expect(element.textContent).not.toContain(UI.OWN);
    expect(buttons().some(b => b.hasAttribute('aria-disabled'))).toBeFalse();
  });

  it('should block whoever asked for it and say why', async () => {
    const { element, buttons } = await create(7);

    expect(element.textContent).toContain(UI.OWN);
    expect(buttons().every(b => b.getAttribute('aria-disabled') === 'true' && b.getAttribute('aria-description') === UI.OWN)).toBeTrue();
  });
});
