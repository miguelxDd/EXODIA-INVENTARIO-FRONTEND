import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ROLES_UI } from '@core/constants/roles.constants';
import type { AccionEfectiva } from '@core/models';
import { listNames } from './role-errors';

const UI = ROLES_UI.EFFECTIVE;

/** What a set of roles lets a person do, by service, with the role each action comes from. */
@Component({
  selector: 'app-effective-actions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (group of groups(); track group.service) {
      <details>
        <summary>{{ group.service }} <span class="muted">· {{ group.count }}</span></summary>
        <ul>
          @for (item of group.actions; track item.code) {
            <li>{{ item.name }} <span class="field-hint">{{ item.from }}</span></li>
          }
        </ul>
      </details>
    } @empty {
      <p class="field-hint">{{ emptyText }}</p>
    }
  `,
  styles: [`
    details { border-bottom: 1px solid var(--p-content-border-color); padding: 0.5rem 0; }
    summary { cursor: pointer; font-weight: 600; }
    ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr)); gap: 0.5rem 1rem; margin: 0.5rem 0 0; padding-left: 1.25rem; }
    li { min-width: 0; overflow-wrap: anywhere; }
    .muted { color: var(--p-text-muted-color); font-weight: 400; }
  `],
})
export class EffectiveActionsComponent {
  readonly actions = input.required<AccionEfectiva[]>();
  readonly roleNames = input.required<ReadonlyMap<number, string>>();
  readonly emptyText = UI.EMPTY;

  readonly groups = computed(() => {
    const names = this.roleNames();
    const groups = new Map<string, { code: string; name: string; from: string }[]>();
    for (const action of this.actions()) {
      const service = action.servicio ?? UI.OTHER_SERVICE;
      const extra = action.adicional;
      const from = [
        action.roles.length ? UI.FROM(listNames(action.roles.map(id => names.get(id) ?? UI.UNKNOWN_ROLE))) : '',
        extra ? UI.EXTRA(extra.venceEn && formatDate(extra.venceEn, 'dd/MM/yyyy HH:mm', 'en-US')) : '',
      ].filter(Boolean).join(' · ');
      groups.set(service, [...groups.get(service) ?? [], { code: action.accion, name: action.nombre, from }]);
    }
    return [...groups].sort(([a], [b]) => a.localeCompare(b, 'es')).map(([service, actions]) => ({
      service, count: UI.COUNT(actions.length),
      actions: actions.sort((a, b) => a.name.localeCompare(b.name, 'es')),
    }));
  });
}
