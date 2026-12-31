import { DestroyRef, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl } from '@angular/forms';
import { Observable, Subscription } from 'rxjs';
import { FORM_UI } from '@core/constants/form.constants';
import { readApiError } from '@core/utils/api-error';
import { ServerFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';

const fieldPath = (campo: string) => campo.replace(/\[(\d+)\]/g, '.$1').replace(/\.\d+(?=\.|$)/g, '.*');

/** Text for the banner of a form: the errors of the fields in `shown` are left to their field. */
export const errorText = (error: unknown, shown: readonly string[] = []): string => {
  const { codigo, mensaje, errores } = readApiError(error);
  const rest = errores.filter(e => !e.campo || !shown.includes(fieldPath(e.campo)));
  const summary = rest.length < errores.length ? FORM_UI.ERRORS.CHECK_FIELDS : mensaje;
  return [summary, ...rest.map(e => e.mensaje), codigo && `(${codigo})`].filter(Boolean).join(' ');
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

/**
 * A write action: one at a time, with the reason it failed. `fields` are the request fields the view shows an
 * error under with `of()` (`lineas.*.importe` for any line); editing `form` clears them.
 */
export function command(fields: readonly string[] = [], form?: AbstractControl | readonly AbstractControl[]) {
  const destroyRef = inject(DestroyRef);
  const injector = inject(Injector);
  const busy = signal(false);
  const error = signal<string | null>(null);
  const failure = signal<unknown>(null);
  const named = new ServerFieldErrors();
  const reset = () => {
    error.set(null);
    failure.set(null);
    named.clear();
  };
  for (const control of form ? [form].flat() : []) {
    (control as AbstractControl).valueChanges.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => named.clear());
  }
  return {
    busy,
    error,
    failure,
    reset,
    of: (path: string) => named.of(path),
    run<T>(source: Observable<T>, done: (value: T) => void, failed?: (failure: unknown) => void): void {
      if (busy()) return;
      busy.set(true);
      reset();
      source.pipe(takeUntilDestroyed(destroyRef)).subscribe({
        next: value => {
          busy.set(false);
          done(value);
        },
        error: reason => {
          busy.set(false);
          failure.set(reason);
          error.set(errorText(reason, fields));
          if (named.show(reason) && fields.length) focusFirstError(injector);
          failed?.(reason);
        },
      });
    },
  };
}
