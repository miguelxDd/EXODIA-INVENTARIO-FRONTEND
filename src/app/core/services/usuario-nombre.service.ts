import { DestroyRef, Injectable, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, map } from 'rxjs';
import { API } from '@core/constants';
import { ApiResponse } from '@core/models';
import { BaseApiService } from './base-api.service';
import { SessionService } from './session.service';

/** Accesos rejects longer lists with ACC-005. */
const MAX_IDS = 200;

export interface UserName {
  id: number;
  nombre: string;
}

/** Names of the users of the active company, kept in memory only. */
@Injectable({ providedIn: 'root' })
export class UsuarioNombreService extends BaseApiService {
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly requested = new Set<number>();
  private readonly queue = new Set<number>();
  private owner: string | null = null;

  // null: Accesos did not name the id, or the request failed.
  private readonly names = signal<ReadonlyMap<number, string | null>>(new Map());

  constructor() {
    super();
    effect(() => {
      this.session.sessionKey();
      untracked(() => this.sync());
    });
  }

  /** Active members to choose from; Accesos only answers whoever has a gasto permission. */
  activos(): Observable<UserName[]> {
    return this.http.get<ApiResponse<UserName[]>>(`${API.ACCESS}/usuarios/nombres`).pipe(map(response => response.datos));
  }

  /** undefined while loading. */
  nameOf(id: number): string | null | undefined {
    return this.names().get(id);
  }

  /** The ids asked for in the same turn travel in one request. */
  ensure(ids: readonly number[]): void {
    this.sync();
    const missing = ids.filter(id => id > 0 && !this.requested.has(id));
    if (missing.length === 0) return;
    if (this.queue.size === 0) queueMicrotask(() => this.flush());
    for (const id of missing) {
      this.requested.add(id);
      this.queue.add(id);
    }
  }

  private flush(): void {
    const ids = [...this.queue];
    this.queue.clear();
    for (let from = 0; from < ids.length; from += MAX_IDS) this.fetch(ids.slice(from, from + MAX_IDS));
  }

  private fetch(ids: number[]): void {
    const owner = this.owner;
    // API.ACCESS already carries its host, so it does not go through `post`.
    this.http.post<ApiResponse<UserName[]>>(`${API.ACCESS}/usuarios/nombres`, { ids }).pipe(map(response => response.datos),
      takeUntilDestroyed(this.destroyRef)).subscribe({
      next: users => {
        if (this.owner !== owner) return;
        const found = new Map(users.map(user => [user.id, user.nombre]));
        this.store(ids, id => found.get(id) ?? null);
      },
      error: () => {
        if (this.owner !== owner) return;
        // A failure is not remembered: the next screen asks again.
        ids.forEach(id => this.requested.delete(id));
        this.store(ids, () => null);
      },
    });
  }

  private store(ids: readonly number[], name: (id: number) => string | null): void {
    this.names.update(current => {
      const next = new Map(current);
      ids.forEach(id => next.set(id, name(id)));
      return next;
    });
  }

  private sync(): void {
    const key = this.session.sessionKey();
    if (key === this.owner) return;
    this.owner = key;
    this.requested.clear();
    this.queue.clear();
    this.names.set(new Map());
  }
}
