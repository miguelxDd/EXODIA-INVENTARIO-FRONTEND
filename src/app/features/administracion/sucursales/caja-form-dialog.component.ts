import { ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ADMINISTRACION_UI } from '@core/constants';
import type { PuntoVenta, Sucursal } from '@core/models';
import { EstructuraEmpresaService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { structureFailure } from './estructura-errors';
import { suggestPointCode } from './estructura-utils';

const UI = ADMINISTRACION_UI.BRANCHES.REGISTER_FORM;

@Component({
  selector: 'app-caja-form-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, InputTextModule, MessageModule, FormFieldComponent],
  template: `
    <p-dialog [header]="title()" [visible]="true" (visibleChange)="closed.emit()" [modal]="true" styleClass="dialog-md"
      [closable]="!saving()" [closeOnEscape]="!saving()">
      <form class="form" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (failure()) { <p-message severity="error" role="alert" [text]="failure()" /> }
        <div class="form-grid">
          <app-form-field class="span-full" [label]="ui.NAME" for="caja-nombre" [control]="form.controls.nombre"
            [hint]="editing() ? null : ui.NAME_HELP" [error]="serverErrors()['nombre'] ?? null">
            <input id="caja-nombre" pInputText formControlName="nombre" maxlength="60" autocomplete="off" />
          </app-form-field>
          <app-form-field [label]="ui.CODE" for="caja-codigo" [control]="form.controls.codPuntoVenta" [hint]="codeHelp()"
            [messages]="{ pattern: ui.CODE_ERROR }" [error]="serverErrors()['codPuntoVenta'] ?? null">
            <input id="caja-codigo" class="upper" pInputText formControlName="codPuntoVenta" maxlength="4" autocomplete="off" />
          </app-form-field>
          <app-form-field [label]="ui.CODE_MH" for="caja-codigo-mh" [control]="form.controls.codPuntoVentaMH"
            [hint]="mhHelp" [messages]="{ pattern: mhError }" [error]="serverErrors()['codPuntoVentaMH'] ?? null">
            <input id="caja-codigo-mh" class="upper" pInputText formControlName="codPuntoVentaMH" maxlength="4" autocomplete="off" />
          </app-form-field>
        </div>
        <p class="preview" aria-live="polite"><span>{{ ui.PREVIEW }}</span><code>{{ preview() }}</code></p>
        <button type="submit" class="sr-only" tabindex="-1" aria-hidden="true"></button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [outlined]="true" [disabled]="saving()" (onClick)="closed.emit()" />
        <p-button type="button" [label]="editing() ? ui.SAVE : ui.CREATE" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .upper { text-transform: uppercase; }
    .preview { display: flex; flex-direction: column; gap: 0.25rem; margin: 0; color: var(--p-text-muted-color); }
    .preview code { color: var(--p-text-color); font-size: 1rem; overflow-wrap: anywhere; }
  `,
})
export class CajaFormDialogComponent implements OnInit {
  private readonly service = inject(EstructuraEmpresaService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly branch = input.required<Sucursal>();
  /** Null creates a register. */
  readonly initial = input<PuntoVenta | null>(null);
  readonly saved = output<PuntoVenta>();
  readonly closed = output<void>();
  readonly outdated = output<void>();

  protected readonly ui = UI;
  protected readonly common = ADMINISTRACION_UI.COMMON;
  protected readonly mhHelp = ADMINISTRACION_UI.BRANCHES.FORM.CODE_MH_HELP;
  protected readonly mhError = ADMINISTRACION_UI.BRANCHES.FORM.CODE_MH_ERROR;
  readonly editing = signal<PuntoVenta | null>(null);
  readonly title = signal('');
  readonly codeHelp = signal('');
  readonly saving = signal(false);
  readonly failure = signal('');
  readonly serverErrors = signal<Record<string, string | undefined>>({});
  private readonly suggested = signal('');
  private key = crypto.randomUUID();

  readonly form = new FormGroup({
    nombre: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(60)] }),
    codPuntoVenta: new FormControl('', { nonNullable: true, validators: [Validators.pattern(/^\s*[Pp]\d{3}\s*$/)] }),
    codPuntoVentaMH: new FormControl('', { nonNullable: true, validators: [Validators.pattern(/^\s*[A-Za-z0-9]{4}\s*$/)] }),
  });

  private readonly typed = toSignal(this.form.controls.codPuntoVenta.valueChanges, { initialValue: '' });
  readonly preview = computed(() => UI.PREVIEW_VALUE(
    this.branch().codEstable, this.typed().trim().toUpperCase() || this.suggested()));

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.serverErrors.set({}));
  }

  ngOnInit(): void {
    const register = this.initial();
    this.editing.set(register);
    if (register) {
      const { nombre, codPuntoVenta } = this.form.controls;
      nombre.addValidators([Validators.required, notBlank]);
      codPuntoVenta.addValidators(Validators.required);
      this.form.reset(this.values(register));
      this.suggested.set(register.codPuntoVenta);
      this.title.set(UI.EDIT_TITLE(register.nombre));
      this.codeHelp.set(UI.CODE_HELP);
    } else {
      const suggested = suggestPointCode(this.branch());
      this.suggested.set(suggested);
      this.title.set(UI.NEW_TITLE(this.branch().nombre));
      this.codeHelp.set(UI.CODE_NEW_HELP(suggested));
    }
  }

  save(): void {
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const value = this.form.getRawValue();
    const register = this.editing();
    const data = {
      nombre: value.nombre.trim() || undefined,
      codPuntoVenta: value.codPuntoVenta.trim().toUpperCase() || undefined,
      codPuntoVentaMH: value.codPuntoVentaMH.trim().toUpperCase() || undefined,
    };
    this.saving.set(true);
    this.failure.set('');
    const call = register
      ? this.service.updateRegister(register.id, { ...data, version: register.version })
      : this.service.createRegister(this.branch().id, data, this.key);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.saving.set(false);
        this.saved.emit(saved);
      },
      error: error => this.fail(error),
    });
  }

  private fail(error: unknown): void {
    const failure = structureFailure(error, UI.ERROR);
    this.saving.set(false);
    this.failure.set(failure.message);
    this.serverErrors.set(failure.fields);
    if (failure.code === 'CFG-049') this.key = crypto.randomUUID();
    if (['CFG-049', 'CFG-010', 'CFG-045'].includes(failure.code ?? '')) this.outdated.emit();
    if (failure.code === 'CFG-008') this.refresh();
    else focusFirstError(this.injector);
  }

  private refresh(): void {
    const id = this.editing()!.id;
    this.outdated.emit();
    this.service.getBranch(this.branch().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: branch => {
        const fresh = branch.puntosVenta.find(register => register.id === id);
        if (!fresh) return this.failure.set(ADMINISTRACION_UI.BRANCHES.ERRORS.NOT_FOUND);
        this.editing.set(fresh);
        const values: Record<string, string> = this.values(fresh);
        for (const [name, control] of Object.entries(this.form.controls)) {
          if (!control.dirty) control.setValue(values[name]);
        }
      },
      error: error => this.failure.set(structureFailure(error, ADMINISTRACION_UI.BRANCHES.LOAD_ERROR).message),
    });
  }

  private values(register: PuntoVenta) {
    return {
      nombre: register.nombre,
      codPuntoVenta: register.codPuntoVenta,
      codPuntoVentaMH: register.codPuntoVentaMH ?? '',
    };
  }
}
