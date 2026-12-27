import { ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { ADMINISTRACION_UI } from '@core/constants';
import type { DatosSucursal, Sucursal, TipoEstablecimiento } from '@core/models';
import { EstructuraEmpresaService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { SvAddressComponent } from '@shared/components/sv-address/sv-address.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { svAddressControls } from '@shared/forms/sv-address';
import { structureFailure } from './estructura-errors';
import { suggestEstablishmentCode } from './estructura-utils';

const UI = ADMINISTRACION_UI.BRANCHES;
const ADDRESS = ['departamento', 'municipio', 'distrito'] as const;
const text = (...validators: ValidatorFn[]) =>
  new FormControl('', { nonNullable: true, validators });

@Component({
  selector: 'app-sucursal-form-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, ButtonModule, DialogModule, InputTextModule, MessageModule, SelectModule,
    FormFieldComponent, SvAddressComponent,
  ],
  template: `
    <p-dialog [header]="title()" [visible]="true" (visibleChange)="closed.emit()" [modal]="true" styleClass="dialog-lg"
      [closable]="!saving()" [closeOnEscape]="!saving()">
      <form class="form" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (failure()) { <p-message severity="error" role="alert" [text]="failure()" /> }
        <div class="form-grid">
          <app-form-field class="span-full" [label]="ui.NAME" for="suc-nombre" [control]="form.controls.nombre" [error]="serverErrors()['nombre'] ?? null">
            <input id="suc-nombre" pInputText formControlName="nombre" maxlength="100" autocomplete="off" [placeholder]="ui.NAME_PLACEHOLDER" />
          </app-form-field>
          <app-form-field [label]="ui.TYPE" for="suc-tipo" [control]="form.controls.tipoEstablecimiento"
            [hint]="branch()?.esCasaMatriz ? ui.TYPE_MAIN_HELP : null" [error]="serverErrors()['tipoEstablecimiento'] ?? null">
            <p-select inputId="suc-tipo" formControlName="tipoEstablecimiento" [options]="types()" optionLabel="label" optionValue="value" appendTo="body" />
          </app-form-field>
          <app-form-field [label]="ui.CODE" for="suc-codigo" [control]="form.controls.codEstable" [hint]="codeHelp()"
            [messages]="{ pattern: ui.CODE_ERROR }" [error]="serverErrors()['codEstable'] ?? null">
            <input id="suc-codigo" class="upper" pInputText formControlName="codEstable" maxlength="4" autocomplete="off" />
          </app-form-field>
          <app-form-field [label]="ui.CODE_MH" for="suc-codigo-mh" [control]="form.controls.codEstableMH" [hint]="ui.CODE_MH_HELP"
            [messages]="{ pattern: ui.CODE_MH_ERROR }" [error]="serverErrors()['codEstableMH'] ?? null">
            <input id="suc-codigo-mh" class="upper" pInputText formControlName="codEstableMH" maxlength="4" autocomplete="off" />
          </app-form-field>
          <app-form-field [label]="ui.PHONE" for="suc-telefono" [control]="form.controls.telefono" [hint]="ui.PHONE_HELP" [error]="serverErrors()['telefono'] ?? null">
            <input id="suc-telefono" pInputText formControlName="telefono" maxlength="30" autocomplete="off" inputmode="tel" />
          </app-form-field>
          <app-form-field class="span-full" [label]="ui.EMAIL" for="suc-correo" [control]="form.controls.correo" [error]="serverErrors()['correo'] ?? null">
            <input id="suc-correo" pInputText formControlName="correo" maxlength="100" autocomplete="off" inputmode="email" />
          </app-form-field>
        </div>
        <fieldset>
          <legend>{{ ui.ADDRESS }}</legend>
          @if (addressError()) { <p-message severity="error" role="alert" [text]="addressError()" /> }
          <app-sv-address [form]="form" idPrefix="suc" />
        </fieldset>
        <button type="submit" class="sr-only" tabindex="-1" aria-hidden="true"></button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [outlined]="true" [disabled]="saving()" (onClick)="closed.emit()" />
        <p-button type="button" [label]="branch() ? ui.SAVE : ui.CREATE" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    fieldset { border: 0; margin: 0; padding: 0; min-width: 0; display: flex; flex-direction: column; gap: var(--form-gap); }
    legend { font-weight: 600; margin-bottom: var(--form-gap); padding: 0; }
    .upper { text-transform: uppercase; }
  `,
})
export class SucursalFormDialogComponent implements OnInit {
  private readonly service = inject(EstructuraEmpresaService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  /** Null creates a branch. */
  readonly initial = input<Sucursal | null>(null);
  readonly branches = input<readonly Sucursal[]>([]);
  readonly saved = output<Sucursal>();
  readonly closed = output<void>();
  readonly outdated = output<void>();

  protected readonly ui = UI.FORM;
  protected readonly common = ADMINISTRACION_UI.COMMON;
  readonly branch = signal<Sucursal | null>(null);
  readonly types = signal<{ value: TipoEstablecimiento; label: string }[]>([]);
  readonly title = signal('');
  readonly codeHelp = signal('');
  readonly saving = signal(false);
  readonly failure = signal('');
  readonly serverErrors = signal<Record<string, string | undefined>>({});
  readonly addressError = signal('');
  private key = crypto.randomUUID();

  readonly form = new FormGroup({
    nombre: text(Validators.required, notBlank, Validators.maxLength(100)),
    tipoEstablecimiento: new FormControl<TipoEstablecimiento>('01', { nonNullable: true }),
    codEstable: text(Validators.required, Validators.pattern(/^\s*[MBSPmbsp]\d{3}\s*$/)),
    codEstableMH: text(Validators.pattern(/^\s*[A-Za-z0-9]{4}\s*$/)),
    ...svAddressControls(),
    complemento: text(Validators.maxLength(200)),
    telefono: text(Validators.minLength(8), Validators.maxLength(30)),
    correo: text(Validators.email, Validators.maxLength(100)),
  });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.serverErrors.set({});
      this.addressError.set('');
    });
  }

  ngOnInit(): void {
    const branch = this.initial();
    this.branch.set(branch);
    const main = !!branch?.esCasaMatriz;
    const codes: TipoEstablecimiento[] = main ? ['02'] : ['01', '04', '07', '20'];
    this.types.set(codes.map(value => ({ value, label: UI.ESTABLISHMENT_TYPES[value] })));
    this.title.set(branch ? UI.FORM.EDIT_TITLE(branch.nombre) : UI.FORM.NEW_TITLE);
    const suggested = suggestEstablishmentCode(this.branches());
    this.codeHelp.set(UI.FORM.CODE_HELP(branch ? undefined : suggested));
    if (branch) this.form.reset(this.values(branch));
    else this.form.controls.codEstable.setValue(suggested);
    if (main) this.form.controls.tipoEstablecimiento.disable();
  }

  save(): void {
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const branch = this.branch();
    const data = this.request();
    this.saving.set(true);
    this.failure.set('');
    const call = branch
      ? this.service.updateBranch(branch.id, { ...data, version: branch.version })
      : this.service.createBranch(data, this.key);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.saving.set(false);
        this.saved.emit(saved);
      },
      error: error => this.fail(error),
    });
  }

  private fail(error: unknown): void {
    const failure = structureFailure(error, UI.FORM.ERROR);
    this.saving.set(false);
    this.failure.set(failure.message);
    this.serverErrors.set(failure.fields);
    this.addressError.set(['departamento', 'municipio', 'distrito', 'complemento']
      .map(field => failure.fields[field]).filter(Boolean).join(' '));
    if (failure.code === 'CFG-049') this.key = crypto.randomUUID();
    if (failure.code === 'CFG-049' || failure.code === 'CFG-010') this.outdated.emit();
    if (failure.code === 'CFG-008') this.refresh();
    else focusFirstError(this.injector);
  }

  // Keeps what the person typed and takes the rest, with the new version, from the server.
  private refresh(): void {
    const id = this.branch()!.id;
    this.outdated.emit();
    this.service.getBranch(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: fresh => {
        this.branch.set(fresh);
        const values: Record<string, unknown> = this.values(fresh);
        const controls: Record<string, FormControl> = this.form.controls;
        const keepAddress = ADDRESS.some(field => controls[field].dirty);
        for (const [name, control] of Object.entries(controls)) {
          if (control.dirty || (keepAddress && (ADDRESS as readonly string[]).includes(name))) continue;
          control.setValue(values[name]);
        }
      },
      error: error => this.failure.set(structureFailure(error, UI.LOAD_ERROR).message),
    });
  }

  private values(branch: Sucursal) {
    return {
      nombre: branch.nombre,
      tipoEstablecimiento: branch.tipoEstablecimiento,
      codEstable: branch.codEstable,
      codEstableMH: branch.codEstableMH ?? '',
      departamento: branch.departamento ?? '',
      municipio: branch.municipio ?? '',
      distrito: branch.distrito ?? '',
      complemento: branch.complemento ?? '',
      telefono: branch.telefono ?? '',
      correo: branch.correo ?? '',
    };
  }

  // PUT replaces everything: an omitted optional is cleared.
  private request(): DatosSucursal {
    const value = this.form.getRawValue();
    const optional = (raw: string) => raw.trim() || undefined;
    return {
      nombre: value.nombre.trim(),
      tipoEstablecimiento: value.tipoEstablecimiento,
      codEstable: value.codEstable.trim().toUpperCase(),
      codEstableMH: optional(value.codEstableMH)?.toUpperCase(),
      departamento: optional(value.departamento),
      municipio: optional(value.municipio),
      distrito: optional(value.distrito),
      complemento: optional(value.complemento),
      telefono: optional(value.telefono),
      correo: optional(value.correo),
    };
  }
}
