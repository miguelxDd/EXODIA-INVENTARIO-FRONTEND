import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { RadioButtonModule } from 'primeng/radiobutton';
import { TagModule } from 'primeng/tag';
import { ADMINISTRACION_UI } from '@core/constants';
import type { Alcance } from '@core/models';
import { ScopeForm, offeredBranches, openScope, scopeFromForm } from './scope-form';
import type { ScopeStructure } from './scope-structure';
import { scopeSummary } from './scope-summary';

/** Company › branch › warehouses and registers, over a form built with `buildScopeForm`. */
@Component({
  selector: 'app-scope-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, CheckboxModule, MessageModule, ProgressSpinnerModule, RadioButtonModule, TagModule],
  templateUrl: './scope-editor.component.html',
  styleUrl: './scope-editor.component.scss',
})
export class ScopeEditorComponent {
  readonly form = input<ScopeForm | null>(null);
  readonly structure = input<ScopeStructure | null>(null);
  readonly original = input<Alcance | undefined>(undefined);
  readonly failed = input(false);
  /** A new account without the structure gets every branch, and says so. */
  readonly creating = input(false);
  readonly idPrefix = input.required<string>();
  readonly retry = output<void>();

  readonly ui = ADMINISTRACION_UI.USERS.SCOPE;
  readonly common = ADMINISTRACION_UI.COMMON;

  private readonly changes = signal(0);

  readonly branches = computed(() => {
    const structure = this.structure();
    const form = this.form();
    if (!structure || !form) return [];
    return offeredBranches(structure, this.original()).flatMap(branch => {
      const group = form.controls.branches.controls[String(branch.id)];
      return group ? [{ ...branch, group }] : [];
    });
  });
  readonly view = computed(() => {
    this.changes();
    const form = this.form();
    const structure = this.structure();
    if (!form || !structure) return null;
    const mode = form.controls.mode.value;
    const scope = scopeFromForm(form, structure, this.original() ?? openScope());
    const chosen = scope.sucursales.modo === 'TODAS' || scope.sucursales.ids.length > 0;
    return {
      mode,
      summary: chosen ? scopeSummary(scope, structure) : [this.ui.SUMMARY_EMPTY],
      problem: (form.errors?.['scope'] as string | undefined) ?? '',
      touched: form.touched,
      selected: new Set(this.branches().filter(b => b.group.controls.selected.value).map(b => b.id)),
      partial: new Set(this.branches().filter(b => !b.group.controls.full.value).map(b => b.id)),
    };
  });

  constructor() {
    effect(onCleanup => {
      const subscription = this.form()?.events.subscribe(() => this.changes.update(n => n + 1));
      onCleanup(() => subscription?.unsubscribe());
    });
  }
}
