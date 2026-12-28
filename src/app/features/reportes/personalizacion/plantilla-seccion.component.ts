import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { REPORTES_UI } from '@core/constants';

/** Collapsible group of the editor; says how many of its fields this scope overrides. */
@Component({
  selector: 'app-plantilla-seccion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <details [open]="open()">
      <summary>
        <i [class]="'icon pi ' + icon()" aria-hidden="true"></i>
        <h2>{{ heading() }}</h2>
        <span class="badge" [class.badge--own]="own() > 0">{{ badge() }}</span>
        <i class="chevron pi pi-chevron-down" aria-hidden="true"></i>
      </summary>
      <div class="body"><ng-content /></div>
    </details>
  `,
  styles: `
    :host { display: block; min-width: 0; }
    :host + :host { border-top: 1px solid var(--p-content-border-color); }
    summary { display: flex; align-items: center; gap: .625rem; padding: .875rem 1rem; cursor: pointer; list-style: none; }
    summary::-webkit-details-marker { display: none; }
    summary:hover { background: var(--p-content-hover-background); }
    summary:focus-visible { outline: 2px solid var(--p-primary-color); outline-offset: -2px; }
    h2 { flex: 1; margin: 0; font-size: .95rem; font-weight: 700; }
    .icon { color: var(--p-text-muted-color); }
    .badge { color: var(--p-text-muted-color); font-size: .75rem; }
    .badge--own { padding: .1rem .5rem; border: 1px solid var(--p-primary-color); border-radius: var(--radius-full);
      color: var(--p-text-color); font-weight: 600; }
    .chevron { font-size: .75rem; color: var(--p-text-muted-color); transition: transform var(--transition-fast); }
    details[open] .chevron { transform: rotate(180deg); }
    .body { display: flex; flex-direction: column; gap: 1.25rem; padding: .25rem 1rem 1.25rem; }
  `,
})
export class PlantillaSeccionComponent {
  readonly heading = input.required<string>();
  readonly icon = input.required<string>();
  readonly own = input(0);
  readonly open = input(false);

  protected readonly badge = computed(() =>
    this.own() ? REPORTES_UI.TEMPLATES.OWN_COUNT(this.own()) : REPORTES_UI.TEMPLATES.INHERITED_ALL);
}
