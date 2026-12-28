// Uso: <app-location-path [segments]="segments" code="Z01-P01" [navigable]="true" (segmentSelected)="..." />; en celdas, [compact]="true".
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { REFERENCE_UI, SCOPE_TYPE_LABELS } from '@core/constants';
import { PathSegment, pathText, segmentName } from '@core/utils/location-path';

@Component({
  selector: 'app-location-path',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (compact()) {
      <span class="compact" [title]="text()">{{ text() }}</span>
    } @else {
    <ol [attr.aria-label]="ui.PATH_ARIA">
      @for (item of items(); track item.key; let last = $last) {
        <li>
          @if (navigable() && !last && item.segment.id !== null) {
            <button type="button" class="segment link" (click)="segmentSelected.emit(item.segment)">
              <span class="type">{{ item.type }}</span> <span class="name">{{ item.name }}</span>
            </button>
          } @else {
            <span class="segment" [attr.aria-current]="navigable() && last ? 'location' : null">
              <span class="type">{{ item.type }}</span> <span class="name">{{ item.name }}</span>
            </span>
          }
          @if (!last) { <span class="separator" aria-hidden="true">›</span> }
        </li>
      }
    </ol>
    }
    @if (code()) { <code>{{ code() }}</code> }
  `,
  styles: `
    :host { display: flex; flex-direction: column; align-items: flex-start; gap: 0.25rem; min-width: 0; }
    .compact { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; min-width: 11rem; max-width: 18rem; }
    ol { display: flex; flex-wrap: wrap; gap: 0.25rem; margin: 0; padding: 0; list-style: none; }
    li { display: inline-flex; align-items: center; gap: 0.25rem; }
    .segment { display: inline-flex; align-items: baseline; gap: 0.3rem; padding: 0.1rem 0.45rem; border: 1px solid var(--p-content-border-color);
      border-radius: 6px; background: var(--p-content-background); color: var(--p-text-color); font: inherit; }
    .link { cursor: pointer; }
    .link:hover { background: var(--p-content-hover-background); }
    .link:focus-visible { outline: 2px solid var(--p-primary-color); outline-offset: 1px; }
    .type { font-size: 0.7rem; text-transform: uppercase; color: var(--p-text-muted-color); }
    .separator { color: var(--p-text-muted-color); }
    code { font-size: 0.75rem; color: var(--p-text-muted-color); }
  `,
})
export class LocationPathComponent {
  readonly segments = input.required<readonly PathSegment[]>();
  readonly code = input<string | null>(null);
  readonly navigable = input(false);
  // One clamped line of text for table cells; chips are for details.
  readonly compact = input(false);
  readonly segmentSelected = output<PathSegment>();

  protected readonly ui = REFERENCE_UI;
  protected readonly text = computed(() => pathText(this.segments()));
  protected readonly items = computed(() => this.segments().map(segment => ({
    segment,
    key: `${segment.type}:${segment.id ?? segment.code}`,
    type: SCOPE_TYPE_LABELS[segment.type],
    name: segmentName(segment),
  })));
}
