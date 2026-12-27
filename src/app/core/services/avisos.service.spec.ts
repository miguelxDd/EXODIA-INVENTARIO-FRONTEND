import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import type { Aviso } from '@core/models';
import { AvisosService, NOTICE_FETCH, POLL_MS } from './avisos.service';
import { NotificacionService } from './notificacion.service';
import { SessionService } from './session.service';

// Streams resolve on native tasks: MessageChannel yields to them and the mocked clock does not hold it.
const settle = async () => {
  for (let i = 0; i < 5; i++) {
    await new Promise<void>(resolve => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => resolve();
      channel.port2.postMessage(null);
    });
  }
};

const aviso = (leido: boolean): Aviso =>
  ({ id: 9, tipoEvento: 'x', titulo: 'T', texto: 't', enlace: null, referencia: null, creadoEn: '2026-12-27T00:00:00Z', leido });

describe('AvisosService', () => {
  const token = signal<string | null>('token-a');
  let api: jasmine.SpyObj<NotificacionService>;
  let fetchSpy: jasmine.Spy;
  let expire: jasmine.Spy;
  let source: ReadableStreamDefaultController<Uint8Array>;
  let page: { visibilityState: string; addEventListener: jasmine.Spy };
  let service: AvisosService;

  const flush = async () => {
    TestBed.tick();
    await settle();
  };
  const visibility = async (state: 'visible' | 'hidden') => {
    page.visibilityState = state;
    page.addEventListener.calls.mostRecent().args[1]();
    await flush();
  };
  const send = async (text: string) => {
    source.enqueue(new TextEncoder().encode(text));
    await settle();
  };

  beforeEach(() => {
    jasmine.clock().install();
    token.set('token-a');
    api = jasmine.createSpyObj<NotificacionService>('NotificacionService', ['noLeidas', 'marcarLeida', 'marcarTodas']);
    api.noLeidas.and.returnValue(of(3));
    api.marcarLeida.and.returnValue(of(undefined));
    api.marcarTodas.and.returnValue(of(undefined));
    fetchSpy = jasmine.createSpy('fetch').and.callFake(async () =>
      new Response(new ReadableStream<Uint8Array>({ start: controller => { source = controller; } })));
    expire = jasmine.createSpy('expire');
    page = { visibilityState: 'visible', addEventListener: jasmine.createSpy() };
    TestBed.configureTestingModule({
      providers: [
        { provide: NotificacionService, useValue: api },
        { provide: NOTICE_FETCH, useValue: fetchSpy },
        { provide: SessionService, useValue: { sessionKey: token, expire, active: () => ({ token: token(), companyId: 7 }) } },
      ],
    });
    spyOnProperty(document, 'visibilityState').and.callFake(() => page.visibilityState as DocumentVisibilityState);
    const original = document.addEventListener.bind(document);
    spyOn(document, 'addEventListener').and.callFake((type: string, listener: EventListenerOrEventListenerObject) => {
      if (type === 'visibilitychange') page.addEventListener(type, listener);
      else original(type, listener);
    });
    service = TestBed.inject(AvisosService);
  });

  afterEach(() => {
    service.disconnect();
    jasmine.clock().uninstall();
  });

  it('should count and open the stream with the session headers once connected', async () => {
    service.connect();
    await flush();

    expect(service.unread()).toBe(3);
    const [url, init] = fetchSpy.calls.mostRecent().args;
    expect(url).toContain('/api/v1/notificaciones/bandeja/flujo');
    expect(init.headers).toEqual(jasmine.objectContaining({ Authorization: 'Bearer token-a', 'X-Empresa-Id': '7' }));
  });

  it('should refresh the counter and announce a live notice', async () => {
    service.connect();
    await flush();
    api.noLeidas.and.returnValue(of(4));
    const before = service.revision();

    await send('event:aviso\ndata:{"titulo":"Stock bajo"}\n\n');

    expect(service.unread()).toBe(4);
    expect(service.lastTitle()).toBe('Stock bajo');
    expect(service.revision()).toBeGreaterThan(before);
  });

  it('should apply the reads announced by the stream', async () => {
    service.connect();
    await flush();
    api.noLeidas.and.returnValue(of(1));
    const before = service.revision();

    await send('event:leida\ndata:{"ids":[4,5]}\n\n');
    expect(service.unread()).toBe(1);
    expect(service.revision()).toBe(before + 1);

    api.noLeidas.and.returnValue(throwError(() => new Error()));
    await send('event:leida\ndata:{"todas":true}\n\n');
    expect(service.unread()).toBe(0);
  });

  it('should lower the counter when one or all notices are read', async () => {
    service.connect();
    await flush();
    api.noLeidas.and.returnValue(throwError(() => new Error()));

    service.markRead(aviso(false)).subscribe();
    expect(service.unread()).toBe(2);
    service.markRead(aviso(true)).subscribe();
    expect(service.unread()).toBe(2);
    service.markAll().subscribe();

    expect(service.unread()).toBe(0);
    expect(api.marcarTodas).toHaveBeenCalled();
  });

  it('should poll the counter only while the stream is unavailable', async () => {
    service.connect();
    await flush();
    await send('event:conectado\ndata:ok\n\n');
    api.noLeidas.calls.reset();
    jasmine.clock().tick(POLL_MS);
    expect(api.noLeidas).not.toHaveBeenCalled();

    service.disconnect();
    fetchSpy.and.resolveTo(new Response(null, { status: 503 }));
    service.connect();
    await flush();
    api.noLeidas.calls.reset();
    jasmine.clock().tick(POLL_MS);

    expect(api.noLeidas).toHaveBeenCalled();
  });

  it('should pause while the tab is hidden and resume when it returns', async () => {
    service.connect();
    await flush();
    const signalOfFirst: AbortSignal = fetchSpy.calls.mostRecent().args[1].signal;
    api.noLeidas.calls.reset();

    await visibility('hidden');
    jasmine.clock().tick(5 * POLL_MS);
    expect(signalOfFirst.aborted).toBeTrue();
    expect(api.noLeidas).not.toHaveBeenCalled();
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    await visibility('visible');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(api.noLeidas).toHaveBeenCalled();
  });

  it('should close the stream and clear the counter on logout', async () => {
    service.connect();
    await flush();
    const open: AbortSignal = fetchSpy.calls.mostRecent().args[1].signal;

    token.set(null);
    await flush();

    expect(open.aborted).toBeTrue();
    expect(service.unread()).toBe(0);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('should end the session when the stream answers 401', async () => {
    fetchSpy.and.resolveTo(new Response(null, { status: 401 }));

    service.connect();
    await flush();

    expect(expire).toHaveBeenCalledOnceWith('token-a');
  });
});
