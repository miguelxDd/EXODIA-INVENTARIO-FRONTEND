import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SelectModule } from 'primeng/select';
import { CONFORMIDAD_UI } from '@core/constants';
import { EstadoConformidad } from '@core/models';
import { ConformidadesListaComponent } from './conformidades-lista.component';

@Component({
  selector: 'app-conformidades-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, SelectModule, ConformidadesListaComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
    </div>
    <div class="page-toolbar">
      <p-select [options]="states" [ngModel]="state()" (ngModelChange)="state.set($event)" optionLabel="label" optionValue="value"
        [placeholder]="ui.ALL_STATES" [showClear]="true" [ariaLabel]="ui.FILTER_STATE" />
    </div>
    <section class="surface-panel"><app-conformidades-lista [estado]="state()" /></section>
  `,
})
export class ConformidadesPageComponent {
  readonly ui = CONFORMIDAD_UI;
  readonly states = Object.entries(CONFORMIDAD_UI.STATES).map(([value, label]) => ({ value: value as EstadoConformidad, label }));
  readonly state = signal<EstadoConformidad | null>(null);
}
