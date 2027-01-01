import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import { Observable, map, of } from 'rxjs';
import { DISPUTA_UI } from '@core/constants';
import { EvidenciaDisputa } from '@core/models';
import { readBase64 } from '../archivo-utils';

const MAX_SIZE = 2 * 1024 * 1024;
const TYPES: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
const typeOf = (file: File): string | undefined => TYPES[file.name.split('.').pop()!.toLowerCase()];

export const evidenceOf = (file: File | null): Observable<EvidenciaDisputa | undefined> => file
  ? readBase64(file, DISPUTA_UI.READ_ERROR).pipe(map(contenido => ({ nombre: file.name.slice(-160), tipo: typeOf(file)!, contenido })))
  : of(undefined);

@Component({
  selector: 'app-evidencia-input',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label class="file">{{ ui.EVIDENCE }}
      <input type="file" accept=".pdf,.png,.jpg,.jpeg" [attr.aria-invalid]="!!message()" (change)="choose($event)" />
    </label>
    @if (message(); as text) { <small class="field-error" role="alert">{{ text }}</small> }
  `,
  styles: `.file { display: flex; flex-direction: column; gap: 0.35rem; }`,
})
export class EvidenciaInputComponent {
  readonly ui = DISPUTA_UI;
  readonly file = model<File | null>(null);
  readonly error = input<string | null>(null);
  private readonly invalid = signal(false);
  readonly message = computed(() => this.invalid() ? this.ui.INVALID_FILE : this.error());

  choose(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    const valid = !!file && !!typeOf(file) && file.size > 0 && file.size <= MAX_SIZE;
    this.invalid.set(!!file && !valid);
    this.file.set(valid ? file : null);
  }
}
