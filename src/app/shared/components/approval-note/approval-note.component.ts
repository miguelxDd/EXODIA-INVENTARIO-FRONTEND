import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Says that something was approved without a second signature; renders nothing otherwise. */
@Component({
  selector: 'app-approval-note',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (note(); as text) {<small class="note"><i class="pi pi-info-circle" aria-hidden="true"></i> {{ text }}</small>}`,
  styles: `
    .note { display: block; color: var(--p-text-muted-color); overflow-wrap: anywhere; }
  `,
})
export class ApprovalNoteComponent {
  readonly note = input<string | null | undefined>(null);
}
