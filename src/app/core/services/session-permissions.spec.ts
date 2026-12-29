import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { SessionService } from './session.service';
import { APP_NAVIGATION_ITEMS, CATALOGO_PANTALLAS } from '@core/constants/navigation.constants';

describe('SessionService permissions', () => {
  let session: SessionService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigateByUrl']) },
      ],
    });
    session = TestBed.inject(SessionService);
  });

  function start(actions: string[]): void {
    (session as unknown as { current: { set(value: unknown): void } }).current.set({
      token: 'a'.repeat(43), username: 'ana', companyId: 7, companyName: 'Demo',
      actions, expiresAt: Date.now() + 60_000,
    });
  }

  const menu = () => APP_NAVIGATION_ITEMS.filter(item => session.canOpen(item)).map(item => item.id);

  it('denies everything without a session', () => {
    expect(session.can('catalogo.producto.consultar')).toBeFalse();
    expect(menu()).toEqual([]);
  });

  it('shows only the options whose actions the session holds', () => {
    start(['ventas.venta.consultar', 'catalogo.producto.consultar']);
    expect(menu()).toEqual(['sales-orders']);
  });

  it('should treat an account without actions as account only', () => {
    start([]);
    expect(session.accountOnly()).toBeTrue();
  });

  it('keeps the catalog screens closed to whoever only reads references', () => {
    start(['catalogo.producto.consultar', 'catalogo.tercero.consultar', 'catalogo.unidad.consultar']);
    for (const screen of Object.values(CATALOGO_PANTALLAS)) expect(session.canAny(...screen)).toBeFalse();
    start(['catalogo.producto.crear']);
    expect(session.canAny(...CATALOGO_PANTALLAS.productos)).toBeTrue();
  });
});
