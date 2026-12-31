import { computed, inject } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { Observable } from 'rxjs';
import { command } from '@shared/utils/resource';

export interface Command {
  readonly busy: () => boolean;
  readonly error: () => string;
  /** The rejected request, for `app-data-dialog [failure]`. */
  readonly failure: () => unknown;
  /** Server error of a request field, for `app-form-field [error]`. */
  of(path: string): string | null;
  /** A check made in the view, reported under its field like a server one. */
  fail(campo: string, mensaje: string): void;
  clear(): void;
  run<T>(source: Observable<T>, success: string, done: (value: T) => void): void;
}

/** The shared `command()` plus a success toast; `fields` and `form` work as there. */
export function injectCommand(fields: readonly string[] = [], form?: AbstractControl): Command {
  const toast = inject(MessageService, { optional: true });
  const action = command(fields, form);
  return {
    busy: action.busy,
    error: computed(() => action.error() ?? ''),
    failure: action.failure,
    of: action.of,
    fail: (campo, mensaje) => action.failure.set({ apiError: { estado: 400, codigo: null, mensaje, errores: [{ campo, mensaje }] } }),
    clear: action.reset,
    run: (source, success, done) => action.run(source, value => {
      toast?.add({ severity: 'success', summary: success });
      done(value);
    }),
  };
}
