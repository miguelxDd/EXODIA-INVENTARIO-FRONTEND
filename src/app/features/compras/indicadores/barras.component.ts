import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export interface Barra {
  label: string;
  value: number;
  text: string;
  detail?: string;
}

/** Horizontal bars as a real table: one measure, each value written next to its bar. */
@Component({
  selector: 'app-barras',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <table>
      <caption class="sr-only">{{ caption() }}</caption>
      <tbody>
        @for (row of rows(); track $index) {
          <tr>
            <th scope="row">{{ row.label }}
              @if (row.detail) { <small>{{ row.detail }}</small> }
            </th>
            <td class="track" aria-hidden="true"><span [style.width.%]="width(row.value)"></span></td>
            <td class="value">{{ row.text }}</td>
          </tr>
        }
      </tbody>
    </table>
  `,
  styles: `
    table { width: 100%; border-collapse: collapse; }
    th { text-align: left; font-weight: 400; width: 30%; padding: 0.3rem 0.75rem 0.3rem 0; overflow-wrap: anywhere; }
    small { display: block; color: var(--p-text-muted-color); }
    .track span { display: block; height: 0.6rem; border-radius: 0 4px 4px 0; background: var(--p-primary-color); }
    .value { text-align: right; white-space: nowrap; width: 1%; padding-left: 0.75rem; font-variant-numeric: tabular-nums; }
  `,
})
export class BarrasComponent {
  readonly rows = input.required<readonly Barra[]>();
  readonly caption = input.required<string>();
  private readonly max = computed(() => Math.max(0, ...this.rows().map(r => r.value)));

  width(value: number): number {
    const max = this.max();
    return max > 0 ? Math.max(0, value) / max * 100 : 0;
  }
}
