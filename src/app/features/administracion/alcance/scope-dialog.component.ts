import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { filter, map, startWith, switchMap } from 'rxjs';
import { ADMINISTRACION_UI } from '@core/constants';
import type { UsuarioResponse } from '@core/models';
import { UsuarioService } from '@core/services';
import { adminErrorMessage } from '../admin-errors';
import { ScopeEditorComponent } from './scope-editor.component';
import { buildScopeForm, openScope, restricts, sameScope, scopeFromForm } from './scope-form';
import type { ScopeStructure } from './scope-structure';

/** Edits what an existing member reaches; open while `user` is set. */
@Component({
  selector: 'app-scope-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, CheckboxModule, DialogModule, MessageModule, ScopeEditorComponent],
  template: `
    @if (user(); as target) {
      <p-dialog [header]="ui.TITLE(target.usuario)" [visible]="true" (visibleChange)="closed.emit()" [modal]="true"
        [draggable]="false" styleClass="dialog-md">
        <div class="form">
          @if (error()) { <p-message class="form-alert" severity="error" [text]="error()" /> }
          <p class="field-hint">{{ ui.HELP }}</p>
          <app-scope-editor idPrefix="edit-scope" [form]="form()" [structure]="structure()" [original]="target.alcance"
            [failed]="failed()" (retry)="retry.emit()" />
          @if (takesAway()) {
            <div class="form-check">
              <p-checkbox inputId="scope-close" [formControl]="closeSessions" [binary]="true" />
              <label for="scope-close">{{ ui.CLOSE_SESSIONS }} <span class="field-hint">{{ ui.CLOSE_SESSIONS_HELP }}</span></label>
            </div>
          }
        </div>
        <ng-template #footer>
          <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="closed.emit()" />
          <p-button type="button" [label]="ui.SAVE" icon="pi pi-check" [disabled]="!form()" [loading]="saving()" (onClick)="save()" />
        </ng-template>
      </p-dialog>
    }
  `,
})
export class ScopeDialogComponent {
  private readonly service = inject(UsuarioService);
  private readonly destroyRef = inject(DestroyRef);

  readonly user = input<UsuarioResponse | null>(null);
  readonly structure = input<ScopeStructure | null>(null);
  readonly failed = input(false);
  readonly retry = output<void>();
  readonly closed = output<void>();
  readonly saved = output<{ user: UsuarioResponse; closed: boolean }>();

  readonly ui = ADMINISTRACION_UI.USERS.SCOPE;
  readonly common = ADMINISTRACION_UI.COMMON;
  readonly saving = signal(false);
  readonly error = signal('');
  readonly closeSessions = new FormControl(true, { nonNullable: true });

  readonly form = computed(() => {
    const user = this.user();
    const structure = this.structure();
    return user && structure ? buildScopeForm(structure, user.alcance) : null;
  });
  private readonly revision = signal(0);
  readonly takesAway = computed(() => {
    this.revision();
    const form = this.form();
    const structure = this.structure();
    if (!form || !structure || form.invalid) return false;
    const before = this.user()?.alcance ?? openScope();
    return restricts(before, scopeFromForm(form, structure, before));
  });

  constructor() {
    toObservable(this.form).pipe(
      filter(form => !!form),
      switchMap(form => {
        this.error.set('');
        this.closeSessions.setValue(true);
        return form!.valueChanges.pipe(startWith(null), map((_, index) => index));
      }),
      takeUntilDestroyed(),
    ).subscribe(() => this.revision.update(n => n + 1));
  }

  save(): void {
    const user = this.user();
    const form = this.form();
    const structure = this.structure();
    if (!user || !form || !structure || this.saving()) return;
    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }
    const before = user.alcance ?? openScope();
    const scope = scopeFromForm(form, structure, before);
    if (sameScope(before, scope)) {
      this.closed.emit();
      return;
    }
    const takesAway = restricts(before, scope);
    const cerrarSesiones = takesAway ? this.closeSessions.value : null;
    this.saving.set(true);
    this.error.set('');
    this.service.changeScope(user.usuarioId, { ...scope, cerrarSesiones }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: updated => {
        this.saving.set(false);
        this.saved.emit({ user: updated, closed: cerrarSesiones === true });
      },
      error: error => {
        this.saving.set(false);
        const invalid = (error as { status?: number }).status === 422;
        this.error.set(invalid ? this.ui.INVALID : adminErrorMessage(error, this.ui.ERROR));
      },
    });
  }
}
