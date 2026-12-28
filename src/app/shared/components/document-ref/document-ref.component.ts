// Uso: <app-document-ref [type]="op.tipoReferencia" [id]="op.referenciaId" /> («Recepción REC00000003» con enlace).
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { INVENTARIO_UI, REFERENCE_UI } from '@core/constants';
import { DocumentRef, DocumentReferenceService, RefState, documentKey } from '@core/services';
import { RefTextComponent } from '../ref-text/ref-text.component';

@Component({
  selector: 'app-document-ref',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RefTextComponent],
  template: `
    @if (!type()) {
      {{ empty }}
    } @else if (!linkable() || (number() && state().status === 'unavailable')) {
      {{ label() }} {{ number() }}
    } @else {
      <app-ref-text [state]="state()" [what]="ui.DOCUMENT" [unavailable]="ui.DOCUMENT_UNAVAILABLE(label())" (retry)="retry()">
        @if (document(); as doc) {
          <span>{{ label() }}
            <a [routerLink]="doc.commands" [queryParams]="doc.queryParams" [attr.aria-label]="ui.OPEN_DOCUMENT(label() + ' ' + doc.number)">{{ doc.number }}</a>
          </span>
        }
      </app-ref-text>
    }
  `,
})
export class DocumentRefComponent {
  private readonly references = inject(DocumentReferenceService);

  readonly type = input.required<string | null | undefined>();
  readonly id = input.required<number | null | undefined>();
  // Sent by the API; names what has no screen or cannot be opened with this session.
  readonly number = input<string | null | undefined>(null);

  protected readonly ui = REFERENCE_UI;
  protected readonly empty = INVENTARIO_UI.COMMON.EMPTY_VALUE;
  protected readonly label = computed(() => REFERENCE_UI.DOCUMENT_LABELS[this.type() ?? ''] ?? this.type() ?? '');
  protected readonly linkable = computed(() => this.id() != null && this.references.hasDocument(this.type() ?? ''));
  private readonly key = computed(() => documentKey(this.type() ?? '', this.id() ?? 0));
  protected readonly state = computed<RefState<DocumentRef>>(() => this.references.state(this.key()));
  protected readonly document = computed(() => {
    const state = this.state();
    return state.status === 'ready' ? state.value : null;
  });

  constructor() {
    effect(() => {
      if (!this.linkable()) return;
      const key = this.key();
      untracked(() => this.references.ensure([key]));
    });
  }

  protected retry(): void {
    this.references.retry(this.key());
  }
}
