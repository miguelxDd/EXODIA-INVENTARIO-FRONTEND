import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { ADMINISTRACION_UI } from '@core/constants';
import type { PuntoVenta, Sucursal } from '@core/models';
import { EstructuraEmpresaService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { structureFailure } from './estructura-errors';

const UI = ADMINISTRACION_UI.BRANCHES;

export interface StateTarget {
  branch: Sucursal;
  /** Set when the change is on a register of the branch. */
  register?: PuntoVenta;
  activate: boolean;
}

@Component({
  selector: 'app-estado-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, MessageModule, TextareaModule, FormFieldComponent],
  template: `
    <p-dialog [header]="title()" [visible]="true" (visibleChange)="closed.emit()" [modal]="true" styleClass="dialog-sm"
      [closable]="!saving()" [closeOnEscape]="!saving()">
      <div class="form">
        <p>{{ text() }}</p>
        @if (failure()) {
          <div role="alert">
            <p-message severity="error" [text]="failure()" />
            @for (group of blocking(); track group.title) {
              <p class="blocking">{{ group.title }}</p>
              <ul>@for (name of group.names; track $index) { <li>{{ name }}</li> }</ul>
            }
          </div>
        }
        <app-form-field [label]="ui.REASON" for="estado-motivo" [control]="reason" [hint]="ui.REASON_HELP">
          <textarea id="estado-motivo" pTextarea [formControl]="reason" rows="2" maxlength="200"></textarea>
        </app-form-field>
      </div>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [outlined]="true" [disabled]="saving()" (onClick)="closed.emit()" />
        <p-button type="button" [label]="action()" [severity]="target().activate ? 'primary' : 'danger'"
          [loading]="saving()" [disabled]="blocking().length > 0" (onClick)="confirm()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `p { margin: 0; } .blocking { margin-top: 0.75rem; } ul { margin: 0.25rem 0 0; }`,
})
export class EstadoDialogComponent implements OnInit {
  private readonly service = inject(EstructuraEmpresaService);
  private readonly destroyRef = inject(DestroyRef);

  readonly target = input.required<StateTarget>();
  readonly done = output<string>();
  readonly closed = output<void>();
  readonly outdated = output<void>();

  protected readonly ui = UI.STATE;
  protected readonly common = ADMINISTRACION_UI.COMMON;
  readonly reason = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(200)] });
  readonly title = signal('');
  readonly text = signal('');
  readonly action = signal('');
  readonly saving = signal(false);
  readonly failure = signal('');
  readonly blocking = signal<{ title: string; names: string[] }[]>([]);
  private version = 0;

  ngOnInit(): void {
    const { branch, register, activate } = this.target();
    const name = register?.nombre ?? branch.nombre;
    this.version = register?.version ?? branch.version;
    this.action.set(activate ? UI.ACTIVATE : UI.DEACTIVATE);
    this.title.set(activate ? UI.STATE.ACTIVATE_BRANCH(name) : UI.STATE.DEACTIVATE_BRANCH(name));
    this.text.set(register
      ? (activate ? UI.STATE.ACTIVATE_REGISTER_TEXT : UI.STATE.DEACTIVATE_REGISTER_TEXT)
      : (activate ? UI.STATE.ACTIVATE_BRANCH_TEXT : UI.STATE.DEACTIVATE_BRANCH_TEXT));
  }

  confirm(): void {
    if (this.saving() || this.reason.invalid) return;
    const { branch, register, activate } = this.target();
    const change = { version: this.version, motivo: this.reason.value.trim() || undefined };
    const call: Observable<Sucursal | PuntoVenta> = register
      ? this.service.setRegisterActive(register.id, activate, change)
      : this.service.setBranchActive(branch.id, activate, change);
    this.saving.set(true);
    this.failure.set('');
    this.blocking.set([]);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.done.emit(UI.STATE.DONE(register?.nombre ?? branch.nombre, activate));
      },
      error: error => this.fail(error),
    });
  }

  private fail(error: unknown): void {
    const failure = structureFailure(error, UI.STATE.ERROR);
    this.saving.set(false);
    this.failure.set(failure.message);
    this.blocking.set([
      { title: UI.STATE.BLOCKING_REGISTERS, names: failure.blocking.registers },
      { title: UI.STATE.BLOCKING_WAREHOUSES, names: failure.blocking.warehouses },
    ].filter(group => group.names.length));
    if (failure.code === 'CFG-008') {
      this.failure.set(UI.ERRORS.STALE_STATE);
      this.refresh();
    } else if (['CFG-010', 'CFG-042', 'CFG-045'].includes(failure.code ?? '')) {
      this.outdated.emit();
    }
  }

  private refresh(): void {
    const { branch, register } = this.target();
    this.outdated.emit();
    this.service.getBranch(branch.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: fresh => {
        const current = register ? fresh.puntosVenta.find(item => item.id === register.id) : fresh;
        if (current) this.version = current.version;
        else this.failure.set(UI.ERRORS.NOT_FOUND);
      },
      error: error => this.failure.set(structureFailure(error, UI.LOAD_ERROR).message),
    });
  }
}
