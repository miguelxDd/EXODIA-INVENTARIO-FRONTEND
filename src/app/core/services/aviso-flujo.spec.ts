import { NoticeStream, NoticeStreamHandlers, STREAM_TIMING, SseParser } from './aviso-flujo';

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

describe('SseParser', () => {
  it('should join events split across chunks, even between CR and LF', () => {
    const parser = new SseParser();

    expect(parser.push('event:conec')).toEqual([]);
    expect(parser.push('tado\r')).toEqual([]);
    expect(parser.push('\ndata:ok\r\n\r')).toEqual([]);
    expect(parser.push('\n:latido\n\nevent: aviso\nid: 4\ndata: {"a":1,\ndata: "b":2}\n\n')).toEqual([
      { event: 'conectado', data: 'ok' },
      { event: 'aviso', data: '{"a":1,\n"b":2}' },
    ]);
  });

  it('should ignore an event without data', () => {
    expect(new SseParser().push('event: aviso\n\n')).toEqual([]);
  });
});

describe('NoticeStream', () => {
  let handlers: jasmine.SpyObj<NoticeStreamHandlers>;
  let source: ReadableStreamDefaultController<Uint8Array>;
  let signals: AbortSignal[];
  let stream: NoticeStream;

  const ok = () => new Response(new ReadableStream<Uint8Array>({ start: controller => { source = controller; } }));
  const send = async (text: string) => {
    source.enqueue(new TextEncoder().encode(text));
    await settle();
  };

  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2026, 11, 27));
    signals = [];
    handlers = jasmine.createSpyObj<NoticeStreamHandlers>('handlers',
      ['open', 'connected', 'notice', 'read', 'unavailable', 'unauthorized']);
    handlers.open.and.callFake(async signal => {
      signals.push(signal);
      return ok();
    });
    stream = new NoticeStream(handlers, () => 1);
  });

  afterEach(() => {
    stream.stop();
    jasmine.clock().uninstall();
  });

  it('should deliver the connection and the notices', async () => {
    stream.start();
    await settle();

    await send('event:conectado\ndata:ok\n\nevent:avi');
    await send('so\ndata:{"titulo":"Hola"}\n\n');

    expect(handlers.connected).toHaveBeenCalledTimes(1);
    expect(handlers.notice).toHaveBeenCalledOnceWith('{"titulo":"Hola"}');
  });

  it('should wait longer after each failed attempt, up to a minute', async () => {
    handlers.open.and.resolveTo(new Response(null, { status: 503 }));
    stream.start();
    await settle();

    for (const [attempts, delay] of [[1, 1000], [2, 2000], [3, 4000], [4, 8000]]) {
      jasmine.clock().tick(delay - 1);
      await settle();
      expect(handlers.open).toHaveBeenCalledTimes(attempts);
      jasmine.clock().tick(1);
      await settle();
      expect(handlers.open).toHaveBeenCalledTimes(attempts + 1);
    }
    for (let i = 0; i < 10; i++) {
      jasmine.clock().tick(STREAM_TIMING.MAX_MS);
      await settle();
    }

    expect(handlers.open).toHaveBeenCalledTimes(15);
    expect(handlers.unavailable).toHaveBeenCalled();
  });

  it('should spread the reconnections at random', async () => {
    stream = new NoticeStream(handlers, () => 0);
    handlers.open.and.rejectWith(new TypeError('network'));
    stream.start();
    await settle();

    jasmine.clock().tick(500);
    await settle();

    expect(handlers.open).toHaveBeenCalledTimes(2);
  });

  it('should reconnect when the server closes a long connection, starting from the shortest delay', async () => {
    stream.start();
    await settle();
    await send('event:conectado\ndata:ok\n\n');
    for (let i = 0; i < 5; i++) {
      jasmine.clock().tick(60_000);
      await send(':latido\n\n');
    }

    source.close();
    await settle();
    jasmine.clock().tick(STREAM_TIMING.BASE_MS);
    await settle();

    expect(handlers.open).toHaveBeenCalledTimes(2);
    expect(handlers.unavailable).not.toHaveBeenCalled();
  });

  it('should drop a silent connection and open another', async () => {
    stream.start();
    await settle();

    jasmine.clock().tick(STREAM_TIMING.SILENCE_MS);
    jasmine.clock().tick(STREAM_TIMING.BASE_MS);
    await settle();

    expect(signals[0].aborted).toBeTrue();
    expect(handlers.open).toHaveBeenCalledTimes(2);
    expect(handlers.unavailable).toHaveBeenCalledTimes(1);
  });

  it('should abort and stay closed once stopped', async () => {
    stream.start();
    await settle();

    stream.stop();
    jasmine.clock().tick(10 * STREAM_TIMING.MAX_MS);
    await settle();

    expect(signals[0].aborted).toBeTrue();
    expect(handlers.open).toHaveBeenCalledTimes(1);
  });

  it('should report a 401 once and not retry', async () => {
    handlers.open.and.resolveTo(new Response(null, { status: 401 }));
    stream.start();
    await settle();

    jasmine.clock().tick(10 * STREAM_TIMING.MAX_MS);
    await settle();

    expect(handlers.unauthorized).toHaveBeenCalledTimes(1);
    expect(handlers.open).toHaveBeenCalledTimes(1);
  });
});
