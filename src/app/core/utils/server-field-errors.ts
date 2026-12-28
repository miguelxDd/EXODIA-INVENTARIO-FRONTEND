import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl } from '@angular/forms';
import { readApiError } from './api-error';

/** The `errores[]` of a rejected request, to show under each `app-form-field`. Paths read `lineas.0.cantidad`. */
export class ServerFieldErrors {
  private readonly errors = signal<ReadonlyMap<string, string>>(new Map());

  // `aliases` renames a request field to the one of the form, whatever its line.
  constructor(private readonly aliases: Readonly<Record<string, string>> = {}) {}

  of(path: string): string | null {
    return this.errors().get(path) ?? null;
  }

  /** True when the response named at least one field. */
  show(error: unknown): boolean {
    const found = new Map<string, string>();
    for (const { campo, mensaje } of readApiError(error).errores) {
      if (!campo) continue;
      const path = campo.replace(/\[(\d+)\]/g, '.$1');
      const name = path.slice(path.lastIndexOf('.') + 1);
      const key = path.slice(0, path.length - name.length) + (this.aliases[name] ?? name);
      const former = found.get(key);
      found.set(key, former ? `${former}. ${mensaje}` : mensaje);
    }
    this.errors.set(found);
    return found.size > 0;
  }

  clear(): void {
    if (this.errors().size) this.errors.set(new Map());
  }
}

/** Errors that go away as soon as the person edits any of the forms; call it from an injection context. */
export function serverFieldErrors(
  forms: readonly AbstractControl[],
  aliases?: Readonly<Record<string, string>>,
): ServerFieldErrors {
  const errors = new ServerFieldErrors(aliases);
  const destroyRef = inject(DestroyRef);
  forms.forEach(form => form.valueChanges.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => errors.clear()));
  return errors;
}
