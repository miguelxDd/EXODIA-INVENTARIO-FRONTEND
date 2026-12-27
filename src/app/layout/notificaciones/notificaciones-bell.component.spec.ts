import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AvisosService, NotificacionService, SessionService } from '@core/services';
import { NotificacionesBellComponent } from './notificaciones-bell.component';

describe('NotificacionesBellComponent', () => {
  const unread = signal(2);
  let markAll: jasmine.Spy;

  beforeEach(() => {
    markAll = jasmine.createSpy('markAll').and.returnValue(of(undefined));
    const api = jasmine.createSpyObj<NotificacionService>('NotificacionService', ['bandeja']);
    api.bandeja.and.returnValue(of({
      contenido: [{ id: 41, tipoEvento: 'x', titulo: 'Stock bajo', texto: 'Quedan 3', enlace: null, referencia: { tipo: 'VENTA', codigo: 'VE-000008', id: null }, creadoEn: '2026-12-27T00:00:00Z', leido: false }],
      pagina: 0, tamano: 8, total: 1,
    }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]), provideNoopAnimations(),
        { provide: NotificacionService, useValue: api },
        { provide: SessionService, useValue: { can: () => false } },
        { provide: AvisosService, useValue: {
          unread, revision: signal(0), lastTitle: signal(''), markAll, connect: () => undefined, disconnect: () => undefined,
        } },
      ],
    });
  });

  it('should open the panel with focus, list the notices and give the focus back on Escape', async () => {
    const fixture = TestBed.createComponent(NotificacionesBellComponent);
    fixture.autoDetectChanges();
    const bell: HTMLButtonElement = fixture.nativeElement.querySelector('button.bell');
    expect(bell.getAttribute('aria-label')).toContain('2 avisos sin leer');

    bell.click();
    await new Promise(resolve => setTimeout(resolve, 200));
    const panel = document.querySelector<HTMLElement>('[role="dialog"][aria-labelledby="notices-title"]')!;

    expect(panel.textContent).toContain('Stock bajo');
    expect(panel.textContent).toContain('VE-000008');
    expect(panel.querySelector('.reference--link')).toBeNull();
    expect(panel.textContent).not.toContain('41');
    expect(document.activeElement).toBe(panel);

    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();

    expect(document.activeElement).toBe(bell);
    expect(bell.getAttribute('aria-expanded')).toBe('false');
  });
});
