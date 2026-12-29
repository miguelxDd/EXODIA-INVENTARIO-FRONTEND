import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { AccordionModule } from 'primeng/accordion';
import { InputTextModule } from 'primeng/inputtext';
import { TagModule } from 'primeng/tag';
import { ROLES_UI } from '@core/constants/roles.constants';
import type { AccionCatalogo, ServicioAcciones } from '@core/models';
import { indexActions, missingDependency, plain, toggle } from './matrix-utils';

const UI = ROLES_UI.MATRIX;

interface ActionView {
  code: string;
  name: string;
  description: string;
  high: boolean;
  checked: boolean;
  disabled: boolean;
  reason: string;
  requires: string;
}

interface ServiceView {
  id: string;
  name: string;
  byModule: boolean;
  whole: string;
  count: string;
  codes: string[];
  all: boolean;
  some: boolean;
  wholeDisabled: boolean;
  resources: { id: string; name: string; actions: ActionView[] }[];
}

/** Actions of the company grouped by service and resource, to build a role. */
@Component({
  selector: 'app-action-matrix',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AccordionModule, InputTextModule, TagModule],
  templateUrl: './action-matrix.component.html',
  styleUrl: './action-matrix.component.scss',
})
export class ActionMatrixComponent {
  readonly catalog = input.required<ServicioAcciones[]>();
  readonly selected = input.required<ReadonlySet<string>>();
  /** Actions of the session: only these can be granted or taken. */
  readonly held = input.required<ReadonlySet<string>>();
  readonly readOnly = input(false);
  readonly selectedChange = output<Set<string>>();

  readonly ui = UI;
  readonly search = signal('');
  readonly onlySelected = signal(false);
  private readonly index = computed(() => indexActions(this.catalog()));
  readonly total = computed(() => UI.SELECTED(this.selected().size, this.index().size));

  readonly services = computed<ServiceView[]>(() => {
    const term = plain(this.search().trim());
    const only = this.onlySelected();
    const selected = this.selected();
    const narrowed = !!term || only;
    return this.catalog().flatMap(service => {
      const name = service.nombre ?? service.servicio;
      const all = service.recursos.flatMap(r => r.acciones);
      const codes = all.map(a => a.codigo);
      const grantable = codes.filter(code => this.canGrant(code));
      const resources = service.recursos.flatMap(resource => {
        const matches = !term || plain(`${name} ${resource.nombre}`).includes(term);
        const actions = resource.acciones
          .filter(a => (matches || plain(a.nombre).includes(term)) && (!only || selected.has(a.codigo)))
          .map(a => this.view(a));
        return actions.length ? [{ id: `${service.servicio}.${resource.codigo}`, name: resource.nombre, actions }] : [];
      });
      const byModule = !service.porAccion || !codes.length;
      if (byModule ? narrowed && !(term && plain(name).includes(term)) : !resources.length) return [];
      const marked = codes.filter(code => selected.has(code)).length;
      return [{
        id: service.servicio, name, byModule, resources, codes: grantable,
        whole: UI.WHOLE_SERVICE(name),
        count: byModule ? '' : UI.SERVICE_COUNT(marked, codes.length),
        all: !!grantable.length && grantable.every(code => selected.has(code)),
        some: grantable.some(code => selected.has(code)),
        wholeDisabled: this.readOnly() || !grantable.length,
      }];
    });
  });

  // Searching opens every service with matches; otherwise the person decides.
  readonly open = linkedSignal<boolean, string[]>({
    source: () => !!this.search().trim() || this.onlySelected(),
    computation: narrowed => (narrowed ? this.catalog().map(s => s.servicio) : []),
  });

  setOpen(value: unknown): void {
    this.open.set([value].flat().filter((id): id is string => typeof id === 'string'));
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  onOnlySelected(event: Event): void {
    this.onlySelected.set((event.target as HTMLInputElement).checked);
  }

  set(codes: string[], event: Event): void {
    if (this.readOnly()) return;
    const on = (event.target as HTMLInputElement).checked;
    this.selectedChange.emit(toggle(this.selected(), codes, on, this.index()));
  }

  private canGrant(code: string): boolean {
    return !missingDependency(code, this.held(), this.index());
  }

  private view(action: AccionCatalogo): ActionView {
    const index = this.index();
    const missing = this.readOnly() ? null : missingDependency(action.codigo, this.held(), index);
    const needs = action.dependeDe.map(code => index.get(code)?.nombre).filter(Boolean);
    return {
      code: action.codigo,
      name: action.nombre,
      description: action.descripcion ?? '',
      high: action.riesgo === 'ALTO',
      checked: this.selected().has(action.codigo),
      disabled: this.readOnly() || !!missing,
      reason: !missing ? '' : missing === action.codigo ? UI.NOT_HELD : UI.NEEDS_NOT_HELD(index.get(missing)!.nombre),
      requires: needs.length ? UI.REQUIRES(needs.map(name => `«${name}»`).join(', ')) : '',
    };
  }
}
