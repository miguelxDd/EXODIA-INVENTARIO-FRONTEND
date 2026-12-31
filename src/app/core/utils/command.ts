import { DestroyRef, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';
import { Observable } from 'rxjs';
import { focusFirstError } from '@shared/forms/focus-first-error';
import type { ApiFieldError } from '@core/models';
import { readApiError } from './api-error';
import { moneyError } from './money-error';

export interface Command {
  readonly busy: () => boolean;
  readonly error: () => string;
  /** Errors the server tied to a field; `campo` uses dots, e.g. `detalle.0.importe`. */
  readonly fieldErrors: () => readonly ApiFieldError[];
  field(path: string): string | null;
  clear(): void;
  run<T>(source: Observable<T>, success: string, done: (value: T) => void, fallback?: string): void;
}

const FALLBACK = 'No se pudo completar la acción. Revisa los datos e inténtalo de nuevo.';

/** One write at a time: busy flag, error text and success toast. */
export function injectCommand(): Command {
  const destroyRef = inject(DestroyRef);
  const toast = inject(MessageService, { optional: true });
  const busy = signal(false);
  const error = signal('');
  const injector = inject(Injector);
  const fields = signal<readonly ApiFieldError[]>([]);
  const reset = () => {
    error.set('');
    if (fields().length) fields.set([]);
  };
  return {
    busy: busy.asReadonly(),
    error: error.asReadonly(),
    fieldErrors: fields.asReadonly(),
    field: path => fields().filter(f => f.campo === path).map(f => f.mensaje).join('. ') || null,
    clear: reset,
    run(source, success, done, fallback = FALLBACK) {
      if (busy()) return;
      busy.set(true);
      reset();
      source.pipe(takeUntilDestroyed(destroyRef)).subscribe({
        next: value => {
          busy.set(false);
          toast?.add({ severity: 'success', summary: success });
          done(value);
        },
        error: err => {
          busy.set(false);
          error.set(moneyError(err, fallback));
          const found = readApiError(err).errores.filter(e => e.campo)
            .map(e => ({ ...e, campo: e.campo!.replace(/\[(\d+)\]/g, '.$1')}));
          fields.set(found);
          if (found.length) focusFirstError(injector);
        },
      });
    },
  };
}
