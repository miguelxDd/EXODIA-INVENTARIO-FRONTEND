import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { APP_NAVIGATION_ITEMS } from '@core/constants';
import { AuditoriaAccesoService, SessionService, UsuarioService } from '@core/services';
import { AuditoriaPageComponent } from './auditoria-page.component';

describe('AuditoriaPageComponent', () => {
  let audit: jasmine.SpyObj<AuditoriaAccesoService>;

  beforeEach(() => {
    audit = jasmine.createSpyObj<AuditoriaAccesoService>('AuditoriaAccesoService', ['list']);
    audit.list.and.returnValue(of({ contenido: [], pagina: 0, tamano: 20, total: 0 }));
    const users = jasmine.createSpyObj<UsuarioService>('UsuarioService', ['list']);
    users.list.and.returnValue(of([{ usuarioId: 4, empresaId: 1, usuario: 'ana', activo: true }]));
    TestBed.configureTestingModule({
      providers: [
        { provide: AuditoriaAccesoService, useValue: audit },
        { provide: UsuarioService, useValue: users },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ usuarioId: '4' }) } } },
      ],
    });
  });

  const create = () => TestBed.createComponent(AuditoriaPageComponent).componentInstance;

  it('should query the user received in the address', () => {
    const page = create();

    expect(audit.list.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ usuarioId: 4, pagina: 0, tamano: 20 }));
    expect(page.userOptions()).toEqual([{ value: 4, label: 'ana' }]);
  });

  it('should return to the first page when a filter changes', () => {
    const page = create();
    page.onPage({ first: 40 });
    expect(audit.list.calls.mostRecent().args[0].pagina).toBe(2);

    page.filters.patchValue({ tipo: 'BLOQUEO', desde: new Date(2026, 11, 1), hasta: new Date(2026, 11, 2) });

    expect(audit.list.calls.mostRecent().args[0])
      .toEqual(jasmine.objectContaining({ tipo: 'BLOQUEO', desde: '2026-12-01', hasta: '2026-12-02', pagina: 0 }));
  });

  it('should not query an inverted date range', () => {
    const page = create();
    audit.list.calls.reset();

    page.filters.patchValue({ desde: new Date(2026, 11, 5), hasta: new Date(2026, 11, 1) });

    expect(page.rangeInvalid()).toBeTrue();
    expect(audit.list).not.toHaveBeenCalled();
  });

  it('should show the typed name of a failed login without account', () => {
    audit.list.and.returnValue(of({
      pagina: 0, tamano: 20, total: 1,
      contenido: [{
        id: 1, tipo: 'INICIO_SESION', resultado: 'FALLO', motivo: 'Contraseña incorrecta', motivoCodigo: 'CLAVE', usuarioId: null, usuarioNombre: null,
        usuarioEscrito: 'intruso', ip: null, agente: null, fecha: '2026-12-27T10:00:00Z',
      }],
    }));

    expect(create().rows()[0]).toEqual(jasmine.objectContaining(
      { user: 'intruso (usuario escrito)', reason: 'Contraseña incorrecta', event: 'Inicio de sesión', result: 'Fallido', severity: 'danger' }));
  });

  it('should explain a failed load and recover on retry', () => {
    audit.list.and.returnValue(throwError(() => ({ status: 503 })));
    const page = create();
    expect(page.loadError()).not.toBe('');

    audit.list.and.returnValue(of({ contenido: [], pagina: 0, tamano: 20, total: 0 }));
    page.load();

    expect(page.loadError()).toBe('');
  });

  it('should offer the audit entry only to administrators', () => {
    const session = TestBed.inject(SessionService);
    const current = (session as unknown as { current: { set(value: unknown): void } }).current;
    const item = APP_NAVIGATION_ITEMS.find(i => i.id === 'admin-audit')!;
    const signIn = (auditor: boolean) => current.set({
      actions: auditor ? ['accesos.auditoria.consultar'] : ['configuracion.marca.consultar'], expiresAt: Date.now() + 60_000,
    });

    signIn(false);
    expect(session.canOpen(item)).toBeFalse();
    signIn(true);
    expect(session.canOpen(item)).toBeTrue();
  });
});
