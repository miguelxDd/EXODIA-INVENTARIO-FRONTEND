import { DestroyRef, Signal, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, catchError, map, of, switchMap, tap } from 'rxjs';
import { INVENTARIO_UI } from '@core/constants';
import { inventarioErrorMessage } from './inventario-errors';

export interface FocusedDocument<T> {
  readonly id: Signal<number | null>;
  readonly document: Signal<T | null>;
  readonly loading: Signal<boolean>;
  readonly error: Signal<string | null>;
  replace(updated: T): void;
  clear(): void;
}

// Opens one document by the `id` query param (set by scan resolvers); must run in an injection context.
export function focusedDocument<T>(load: (id: number) => Observable<T>): FocusedDocument<T> {
  const route = inject(ActivatedRoute);
  const router = inject(Router);
  const id = signal<number | null>(null);
  const document = signal<T | null>(null);
  const loading = signal(false);
  const error = signal<string | null>(null);

  route.queryParamMap.pipe(
    map(params => {
      const parsed = Number(params.get('id'));
      return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
    }),
    tap(value => {
      id.set(value);
      document.set(null);
      error.set(null);
      loading.set(value !== null);
    }),
    switchMap(value => value === null ? of(null) : load(value).pipe(catchError(err => {
      error.set(inventarioErrorMessage(err, INVENTARIO_UI.FOCUS.LOAD_ERROR));
      return of(null);
    }))),
    takeUntilDestroyed(inject(DestroyRef)),
  ).subscribe(value => {
    document.set(value);
    loading.set(false);
  });

  return {
    id, document, loading, error,
    replace: updated => { if (document() !== null) document.set(updated); },
    clear: () => { void router.navigate([], { queryParams: { id: null }, queryParamsHandling: 'merge' }); },
  };
}
