import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, catchError, from, map, mergeMap, tap } from 'rxjs';
import { SessionService } from './session.service';

const RETRY_COOLDOWN_MS = 30_000;
const CONCURRENCY = 4;

export type RefState<V> =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly value: V }
  | { readonly status: 'unavailable' }
  | { readonly status: 'failed' };

// Resolves ids to what a person reads, once per id, company and active branch; a page asks for all its ids at once.
export abstract class RefCache<K, V> {
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly requested = new Set<K>();
  private readonly retryAfter = new Map<K, number>();
  private context: string | undefined;

  // null marks an id that cannot be resolved (404, 403 or no access), so it is not requested again.
  readonly entries = signal<ReadonlyMap<K, V | null>>(new Map());
  readonly failed = signal<ReadonlySet<K>>(new Set<K>());

  protected abstract fetch(key: K): Observable<V>;

  protected canFetch(_key: K): boolean {
    return true;
  }

  state(key: K): RefState<V> {
    if (!this.canFetch(key)) return { status: 'unavailable' };
    const entry = this.entries().get(key);
    if (entry !== undefined) return entry === null ? { status: 'unavailable' } : { status: 'ready', value: entry };
    return this.failed().has(key) ? { status: 'failed' } : { status: 'loading' };
  }

  retry(key: K): void {
    this.requested.delete(key);
    this.retryAfter.delete(key);
    this.failed.update(current => without(current, key));
    this.ensure([key]);
  }

  /** Takes values another request already brought. */
  put(entries: readonly (readonly [K, V])[]): void {
    this.ensure([]);
    entries.forEach(([key]) => this.requested.add(key));
    this.entries.update(current => new Map<K, V | null>([...current, ...entries]));
    this.failed.update(current => entries.reduce((set, [key]) => without(set, key), current));
  }

  /** Reads every known value again, showing the former one meanwhile. */
  reload(): void {
    const known = [...this.requested];
    this.requested.clear();
    this.retryAfter.clear();
    this.ensure(known);
  }

  ensure(keys: readonly K[]): void {
    const context = this.session.contextKey();
    if (context !== this.context) {
      this.context = context;
      this.requested.clear();
      this.retryAfter.clear();
      this.entries.set(new Map());
      this.failed.set(new Set<K>());
    }
    const now = Date.now();
    const missing = [...new Set(keys)].filter(key =>
      this.canFetch(key) && !this.requested.has(key) && (this.retryAfter.get(key) ?? 0) <= now);
    if (missing.length === 0) return;
    missing.forEach(key => this.requested.add(key));
    from(missing).pipe(
      mergeMap(key => this.fetch(key).pipe(
        map(value => [key, value as V | null] as const),
        catchError(error => {
          const status = (error as { status?: number })?.status;
          if (status === 404 || status === 403) return [[key, null] as const];
          this.requested.delete(key);
          this.retryAfter.set(key, Date.now() + RETRY_COOLDOWN_MS);
          if (this.context === context) this.failed.update(current => new Set(current).add(key));
          return EMPTY;
        }),
      ), CONCURRENCY),
      // A response for a previous context must not leak into the new one.
      tap(([key, value]) => {
        if (this.context !== context) return;
        this.entries.update(current => new Map(current).set(key, value));
        this.failed.update(current => without(current, key));
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();
  }
}

function without<K>(set: ReadonlySet<K>, key: K): ReadonlySet<K> {
  if (!set.has(key)) return set;
  const next = new Set(set);
  next.delete(key);
  return next;
}
