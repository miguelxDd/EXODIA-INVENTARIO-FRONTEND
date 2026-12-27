export interface SseMessage {
  event: string;
  data: string;
}

/** Incremental `text/event-stream` parser: chunks may split lines, even between CR and LF. */
export class SseParser {
  private buffer = '';
  private event = '';
  private data: string[] = [];

  push(chunk: string): SseMessage[] {
    this.buffer += chunk;
    const messages: SseMessage[] = [];
    for (;;) {
      const end = this.buffer.search(/[\r\n]/);
      if (end < 0) break;
      const carriage = this.buffer[end] === '\r';
      if (carriage && end === this.buffer.length - 1) break;
      const line = this.buffer.slice(0, end);
      this.buffer = this.buffer.slice(end + (carriage && this.buffer[end + 1] === '\n' ? 2 : 1));
      if (line) this.field(line);
      else this.dispatch(messages);
    }
    return messages;
  }

  private field(line: string): void {
    const colon = line.indexOf(':');
    if (colon === 0) return;
    const name = colon < 0 ? line : line.slice(0, colon);
    const value = colon < 0 ? '' : line.slice(colon + 1).replace(/^ /, '');
    if (name === 'event') this.event = value;
    else if (name === 'data') this.data.push(value);
  }

  private dispatch(messages: SseMessage[]): void {
    if (this.data.length) messages.push({ event: this.event || 'message', data: this.data.join('\n') });
    this.event = '';
    this.data = [];
  }
}

export interface NoticeStreamHandlers {
  open(signal: AbortSignal): Promise<Response>;
  connected(): void;
  notice(data: string): void;
  read(data: string): void;
  unavailable(): void;
  unauthorized(): void;
}

export const STREAM_TIMING = {
  BASE_MS: 1_000,
  MAX_MS: 60_000,
  // The server sends a heartbeat every 25 s.
  SILENCE_MS: 70_000,
  // A connection has to last this long to forget previous failures.
  STABLE_MS: 30_000,
} as const;

/** Keeps the notice stream open: reconnects with growing, randomised delays until stopped. */
export class NoticeStream {
  private controller?: AbortController;
  private retry?: ReturnType<typeof setTimeout>;
  private silence?: ReturnType<typeof setTimeout>;
  private attempt = 0;
  private running = false;

  constructor(private readonly handlers: NoticeStreamHandlers, private readonly random: () => number = Math.random) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.attempt = 0;
    void this.connect();
  }

  stop(): void {
    this.running = false;
    clearTimeout(this.retry);
    clearTimeout(this.silence);
    this.controller?.abort();
  }

  private async connect(): Promise<void> {
    const controller = this.controller = new AbortController();
    const current = () => this.running && this.controller === controller;
    let connectedAt: number | null = null;
    this.watch(controller);
    try {
      const response = await this.handlers.open(controller.signal);
      if (!current()) return;
      if (response.status === 401) {
        this.stop();
        this.handlers.unauthorized();
        return;
      }
      if (!response.ok || !response.body) throw new Error(`stream ${response.status}`);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      const parser = new SseParser();
      for (;;) {
        const { done, value } = await reader.read();
        if (!current()) return;
        if (done) break;
        this.watch(controller);
        for (const message of parser.push(decoder.decode(value, { stream: true }))) {
          if (message.event === 'conectado') {
            connectedAt = Date.now();
            this.handlers.connected();
          } else if (message.event === 'aviso') {
            this.handlers.notice(message.data);
          } else if (message.event === 'leida') {
            this.handlers.read(message.data);
          }
        }
      }
    } catch {
      if (!current()) return;
    }
    clearTimeout(this.silence);
    if (connectedAt === null) this.handlers.unavailable();
    else if (Date.now() - connectedAt >= STREAM_TIMING.STABLE_MS) this.attempt = 0;
    this.schedule();
  }

  private watch(controller: AbortController): void {
    clearTimeout(this.silence);
    this.silence = setTimeout(() => {
      if (this.controller !== controller) return;
      // Aborting rejects the pending read, but the superseded check would swallow it.
      this.controller = undefined;
      controller.abort();
      this.handlers.unavailable();
      this.schedule();
    }, STREAM_TIMING.SILENCE_MS);
  }

  private schedule(): void {
    const ceiling = Math.min(STREAM_TIMING.MAX_MS, STREAM_TIMING.BASE_MS * 2 ** this.attempt++);
    this.retry = setTimeout(() => void this.connect(), ceiling / 2 + this.random() * ceiling / 2);
  }
}
