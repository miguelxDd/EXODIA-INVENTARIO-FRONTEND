import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { PLANIFICACION_UI } from '@core/constants/planificacion.constants';
import { MesProyectado } from '@core/models/planificacion.model';
import { formatAmount } from '@core/utils/format-money';
import { periodoLabel } from '@core/utils/periodo';

export interface Barra {
  label: string;
  text: string;
  height: number;
  offset: number;
  negative: boolean;
}

/** Bar heights as percentages of the chart, around a zero line. */
export function barras(months: readonly { label: string; value: number }[]): Omit<Barra, 'text'>[] {
  const top = Math.max(0, ...months.map(m => m.value));
  const bottom = Math.min(0, ...months.map(m => m.value));
  const span = top - bottom || 1;
  return months.map(({ label, value }) => ({
    label,
    negative: value < 0,
    height: Math.abs(value) / span * 100,
    offset: (value < 0 ? Math.abs(bottom) + value : Math.abs(bottom)) / span * 100,
  }));
}

@Component({
  selector: 'app-cash-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure>
      <figcaption>{{ title }}</figcaption>
      <ol>
        @for (bar of bars(); track bar.label) {
          <li [attr.aria-label]="bar.text" [title]="bar.text">
            <span class="track"><span class="bar" [class.negative]="bar.negative" [style.height.%]="bar.height"
              [style.bottom.%]="bar.offset"></span></span>
            <span class="month" aria-hidden="true">{{ bar.label }}</span>
          </li>
        }
      </ol>
    </figure>
  `,
  styles: `
    figure { margin: 0 0 var(--space-md); }
    figcaption { font-weight: 600; margin-bottom: 0.5rem; }
    ol { display: flex; gap: 0.375rem; list-style: none; margin: 0; padding: 0; overflow-x: auto; }
    li { flex: 1 1 2.5rem; min-width: 2.5rem; text-align: center; }
    .track { display: block; position: relative; height: 9rem; border-bottom: 1px solid var(--p-content-border-color); }
    .bar { position: absolute; left: 15%; right: 15%; background: var(--p-primary-color); border-radius: 0.25rem; min-height: 2px; }
    .bar.negative { background: var(--p-red-500); }
    .month { font-size: 0.75rem; color: var(--p-text-muted-color); }
  `,
})
export class CashChartComponent {
  readonly months = input.required<readonly MesProyectado[]>();
  readonly title = PLANIFICACION_UI.CASH_CHART;

  readonly bars = computed<Barra[]>(() => barras(this.months()
    .map(m => ({ label: periodoLabel(m.mes), value: m.flujo.efectivoFinal })))
    .map((bar, i) => ({ ...bar, text: PLANIFICACION_UI.CASH_BAR(bar.label, formatAmount(this.months()[i].flujo.efectivoFinal)) })));
}
