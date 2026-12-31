import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription } from 'rxjs';
import { readApiError } from '@core/utils/api-error';

export const errorText = (error: unknown): string => {
  const { codigo, mensaje, errores } = readApiError(error);
  const detail = errores.map(e => e.mensaje).join(' ');
  return [mensaje, detail, codigo && `(${codigo})`].filter(Boolean).join(' ');
};

/** Data of a view with its loading and error state; a new load cancels the previous one. */
export function resource<T>() {
  const destroyRef = inject(DestroyRef);
  const data = signal<T | null>(null);
  const loading = signal(false);
  const error = signal<string | null>(null);
  let pending: Subscription | undefined;
  return {
    data,
    loading,
    error,
    load(source: Observable<T>, loaded?: (value: T) => void): void {
      pending?.unsubscribe();
      loading.set(true);
      error.set(null);
      pending = source.pipe(takeUntilDestroyed(destroyRef)).subscribe({
        next: value => {
          data.set(value);
          loading.set(false);
          loaded?.(value);
        },
        error: failure => {
          error.set(errorText(failure));
          loading.set(false);
        },
      });
    },
  };
}

/** A write action: one at a time, with the reason it failed. */
export function command() {
  const destroyRef = inject(DestroyRef);
  const busy = signal(false);
  const error = signal<string | null>(null);
  return {
    busy,
    error,
    run<T>(source: Observable<T>, done: (value: T) => void, failed?: (failure: unknown) => void): void {
      if (busy()) return;
      busy.set(true);
      error.set(null);
      source.pipe(takeUntilDestroyed(destroyRef)).subscribe({
        next: value => {
          busy.set(false);
          done(value);
        },
        error: failure => {
          busy.set(false);
          error.set(errorText(failure));
          failed?.(failure);
        },
      });
    },
  };
}
