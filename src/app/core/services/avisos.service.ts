import { DOCUMENT } from '@angular/common';
import { Injectable, InjectionToken, NgZone, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, Subject, catchError, switchMap, tap } from 'rxjs';
import { API } from '@core/constants/api.constants';
import type { Aviso } from '@core/models/notificaciones.model';
import { NoticeStream } from './aviso-flujo';
import { NotificacionService } from './notificacion.service';
import { SessionService } from './session.service';

export const NOTICE_FETCH = new InjectionToken<typeof fetch>('NOTICE_FETCH', {
  providedIn: 'root',
  factory: () => (input, init) => fetch(input, init),
});

export const POLL_MS = 60_000;

/** Unread counter and live notices of the signed-in user. Paused while the tab is hidden or nobody listens. */
@Injectable({ providedIn: 'root' })
export class AvisosService {
  private readonly api = inject(NotificacionService);
  private readonly session = inject(SessionService);
  private readonly document = inject(DOCUMENT);
  private readonly zone = inject(NgZone);
  private readonly fetch = inject(NOTICE_FETCH);

  private readonly count = signal(0);
  private readonly changes = signal(0);
  private readonly latest = signal('');
  readonly unread = this.count.asReadonly();
  /** Grows when the inbox may have changed, so open lists can reload. */
  readonly revision = this.changes.asReadonly();
  /** Title of the last notice received live, for screen readers. */
  readonly lastTitle = this.latest.asReadonly();

  private readonly enabled = signal(false);
  private readonly visible = signal(this.document.visibilityState !== 'hidden');
  private readonly counts = new Subject<boolean>();
  private stream?: NoticeStream;
  private poll?: ReturnType<typeof setInterval>;
  private streaming = false;
  private owner: string | null = null;

  constructor() {
    this.counts.pipe(
      switchMap(wanted => !wanted ? EMPTY : this.api.noLeidas().pipe(
        tap(total => this.count.set(total)),
        // The badge keeps its last value; the next poll or notice tries again.
        catchError(() => EMPTY),
      )),
      takeUntilDestroyed(),
    ).subscribe();

    effect(() => {
      const token = this.session.sessionKey();
      const active = this.enabled() && this.visible() && token !== null;
      untracked(() => this.apply(token, active));
    });
  }

  connect(): void {
    this.document.addEventListener('visibilitychange', this.onVisibility);
    this.visible.set(this.document.visibilityState !== 'hidden');
    this.enabled.set(true);
  }

  disconnect(): void {
    this.document.removeEventListener('visibilitychange', this.onVisibility);
    this.enabled.set(false);
    this.halt();
  }

  refresh(): void {
    this.counts.next(true);
  }

  markRead(aviso: Aviso): Observable<void> {
    return this.api.marcarLeida(aviso.id).pipe(tap(() => {
      if (!aviso.leido) this.count.update(total => Math.max(0, total - 1));
      this.changed();
    }));
  }

  markAll(): Observable<void> {
    return this.api.marcarTodas().pipe(tap(() => {
      this.count.set(0);
      this.changed();
    }));
  }

  private readonly onVisibility = () => this.visible.set(this.document.visibilityState !== 'hidden');

  private changed(): void {
    this.changes.update(n => n + 1);
    this.refresh();
  }

  private apply(token: string | null, active: boolean): void {
    if (token !== this.owner) {
      this.owner = token;
      this.halt();
      this.counts.next(false);
      this.count.set(0);
      this.latest.set('');
    }
    if (!active) {
      this.halt();
      return;
    }
    if (this.stream) return;
    this.refresh();
    // Outside Angular: a pending request or timer must not keep the app unstable.
    this.zone.runOutsideAngular(() => {
      this.stream = new NoticeStream({
        open: signal => this.open(signal),
        connected: () => {
          this.streaming = true;
          this.changed();
        },
        notice: data => {
          this.latest.set(titleOf(data));
          this.count.update(total => total + 1);
          this.changed();
        },
        // Read elsewhere (or here): open lists reload and the count comes from the server.
        read: data => {
          if (readsAll(data)) this.count.set(0);
          this.changed();
        },
        unavailable: () => this.streaming = false,
        unauthorized: () => this.zone.run(() => this.session.expire(token!)),
      });
      this.stream.start();
      this.poll = setInterval(() => {
        if (!this.streaming) this.refresh();
      }, POLL_MS);
    });
  }

  private halt(): void {
    this.stream?.stop();
    this.stream = undefined;
    this.streaming = false;
    clearInterval(this.poll);
  }

  // Not HttpClient: the interceptors would buffer the stream and report its failures to the user.
  private open(signal: AbortSignal): Promise<Response> {
    const session = this.session.active();
    if (!session) return Promise.reject(new Error('no session'));
    return this.fetch(`${API.BASE_URL}${API.NOTIFICACIONES}/bandeja/flujo`, {
      headers: {
        Accept: 'text/event-stream',
        Authorization: `Bearer ${session.token}`,
        'X-Empresa-Id': String(session.companyId),
      },
      cache: 'no-store',
      redirect: 'error',
      signal,
    });
  }
}

function readsAll(data: string): boolean {
  try {
    return JSON.parse(data)?.todas === true;
  } catch {
    return false;
  }
}

function titleOf(data: string): string {
  try {
    const title: unknown = JSON.parse(data)?.titulo;
    return typeof title === 'string' ? title : '';
  } catch {
    return '';
  }
}
