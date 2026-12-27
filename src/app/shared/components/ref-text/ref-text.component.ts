import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { REFERENCE_UI } from '@core/constants';
import { RefState } from '@core/services';

// Shared states of anything resolved from an id: skeleton, text, unavailable and retry. The id itself is never shown.
@Component({
  selector: 'app-ref-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, SkeletonModule],
  template: `
    @switch (state().status) {
      @case ('loading') {
        <p-skeleton width="9rem" height="1rem" />
        <span class="sr-only">{{ ui.LOADING }}</span>
      }
      @case ('ready') { <ng-content /> }
      @case ('unavailable') { <span class="muted">{{ unavailable() }}</span> }
      @default {
        <span class="muted">{{ failedText() }}</span>
        <p-button type="button" icon="pi pi-refresh" [text]="true" [rounded]="true" size="small" severity="secondary"
          [ariaLabel]="retryLabel()" (onClick)="retry.emit()" />
      }
    }
  `,
  styles: `
    :host { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 0.25rem; max-width: 100%; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class RefTextComponent<V> {
  readonly state = input.required<RefState<V>>();
  readonly what = input.required<string>();
  readonly unavailable = input.required<string>();
  readonly retry = output<void>();

  protected readonly ui = REFERENCE_UI;
  protected readonly failedText = computed(() => REFERENCE_UI.FAILED(this.what()));
  protected readonly retryLabel = computed(() => REFERENCE_UI.RETRY_ARIA(this.what()));
}
