import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MessageService } from 'primeng/api';
import { Observable } from 'rxjs';
import { moneyError } from './money-error';

export interface Command {
  readonly busy: () => boolean;
  readonly error: () => string;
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
  return {
    busy: busy.asReadonly(),
    error: error.asReadonly(),
    clear: () => error.set(''),
    run(source, success, done, fallback = FALLBACK) {
      if (busy()) return;
      busy.set(true);
      error.set('');
      source.pipe(takeUntilDestroyed(destroyRef)).subscribe({
        next: value => {
          busy.set(false);
          toast?.add({ severity: 'success', summary: success });
          done(value);
        },
        error: err => {
          busy.set(false);
          error.set(moneyError(err, fallback));
        },
      });
    },
  };
}
