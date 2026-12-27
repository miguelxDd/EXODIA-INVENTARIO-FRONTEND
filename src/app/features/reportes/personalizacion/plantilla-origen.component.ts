import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { ButtonModule } from 'primeng/button';
import { REPORTES_UI } from '@core/constants';
import type { FieldView } from './plantilla-reporte.form';

/** Where a field's value comes from, its reset and, for texts, the character count. */
@Component({
  selector: 'app-plantilla-origen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule],
  template: `
    <span class="origin" [class.origin--own]="view().own">
      <i [class]="icon()" aria-hidden="true"></i>{{ originLabel() }}
    </span>
    @if (view().canReset) {
      <p-button [label]="ui.RESET_FIELD" icon="pi pi-undo" size="small" [text]="true" severity="secondary"
        [ariaLabel]="resetLabel()" (onClick)="reset.emit()" />
    }
    @if (max()) {
      <span class="counter" [class.counter--over]="over()">{{ counter() }}</span>
    }
  `,
  styles: `
    :host { display: flex; flex-wrap: wrap; align-items: center; gap: .25rem .75rem; min-height: 2rem; font-size: .8rem; }
    .origin { display: inline-flex; align-items: center; gap: .35rem; color: var(--p-text-muted-color); }
    .origin--own { color: var(--p-primary-color); font-weight: 600; }
    .counter { margin-left: auto; color: var(--p-text-muted-color); }
    .counter--over { color: var(--p-red-500); font-weight: 600; }
  `,
})
export class PlantillaOrigenComponent {
  readonly view = input.required<FieldView>();
  readonly field = input.required<string>();
  readonly length = input(0);
  readonly max = input<number | null>(null);
  readonly reset = output<void>();

  protected readonly ui = REPORTES_UI.TEMPLATES;
  protected readonly originLabel = computed(() => this.ui.ORIGIN[this.view().origin]);
  protected readonly icon = computed(() => this.view().own ? 'pi pi-pencil' : 'pi pi-arrow-down-left');
  protected readonly over = computed(() => !!this.max() && this.length() > this.max()!);
  protected readonly resetLabel = computed(() => this.ui.RESET_FIELD_ARIA(this.field()));
  protected readonly counter = computed(() => this.ui.COUNTER(this.length(), this.max() ?? 0));
}
