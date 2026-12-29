import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MessageModule } from 'primeng/message';
import { ROLES_UI } from '@core/constants/roles.constants';
import type { SimulacionUsuario } from '@core/models';

const UI = ROLES_UI.EFFECTIVE;

/** What would change for a person before saving its roles. */
@Component({
  selector: 'app-simulation-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MessageModule],
  template: `
    @if (blocked(); as reason) { <p-message severity="error" role="alert" [text]="reason" /> }
    @for (block of blocks(); track block.title) {
      <div>
        <strong>{{ block.title }}</strong>
        <ul>@for (name of block.names; track $index) { <li>{{ name }}</li> }</ul>
      </div>
    } @empty {
      <p class="field-hint">{{ unchanged }}</p>
    }
    @if (sessions(); as text) { <p class="field-hint" role="status">{{ text }}</p> }
  `,
  styles: [`
    :host { display: grid; gap: 0.75rem; min-width: 0; }
    p { margin: 0; }
    ul { display: flex; flex-wrap: wrap; gap: 0.25rem 2.25rem; margin: 0.25rem 0 0; padding-left: 1.1rem; }
    li { overflow-wrap: anywhere; }
  `],
})
export class SimulationSummaryComponent {
  readonly simulation = input.required<SimulacionUsuario>();
  /** Names of the actions by code, from the catalog. */
  readonly names = input.required<ReadonlyMap<string, string>>();
  readonly unchanged = UI.UNCHANGED;

  readonly blocked = computed(() => {
    const { permitido, motivo } = this.simulation();
    return permitido ? '' : ROLES_UI.USER.NOT_ALLOWED[motivo ?? ''] ?? ROLES_UI.ERRORS['ACC-035'];
  });
  readonly blocks = computed(() => {
    const { agregadas, quitadas, noConcedibles } = this.simulation();
    const named = (codes: string[]) => codes.map(code => this.names().get(code) ?? ROLES_UI.AUDIT.DETAIL.UNKNOWN_ACTION);
    return [
      { title: UI.ADDED, names: named(agregadas) },
      { title: UI.REMOVED, names: named(quitadas) },
      { title: UI.NOT_GRANTABLE, names: named(noConcedibles) },
    ].filter(block => block.names.length);
  });
  readonly sessions = computed(() => {
    const { sesionesQueSeCerraran, agregadas, quitadas } = this.simulation();
    if (sesionesQueSeCerraran) return UI.SESSIONS_CLOSE(sesionesQueSeCerraran);
    return agregadas.length || quitadas.length ? UI.SESSIONS_REFRESH : '';
  });
}
