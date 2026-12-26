import { ChangeDetectionStrategy, Component, input } from '@angular/core';

let nextId = 0;

/** Titled group of related fields. Add `[sectionActions]` content for buttons next to the title. */
@Component({
  selector: 'app-form-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'form-section',
    role: 'group',
    '[class.form-section--panel]': 'panel()',
    '[attr.aria-labelledby]': 'headingId',
  },
  template: `
    <div class="form-section-header">
      <div>
        @if (level() === 2) { <h2 [id]="headingId">{{ heading() }}</h2> } @else { <h3 [id]="headingId">{{ heading() }}</h3> }
        @if (description()) { <p>{{ description() }}</p> }
      </div>
      <ng-content select="[sectionActions]" />
    </div>
    <ng-content />
  `,
})
export class FormSectionComponent {
  readonly heading = input.required<string>();
  readonly description = input<string | null>(null);
  readonly level = input<2 | 3>(3);
  readonly panel = input(false);
  readonly headingId = `form-section-${++nextId}`;
}
