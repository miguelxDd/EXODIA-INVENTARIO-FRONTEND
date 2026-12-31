import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { ADMINISTRACION_UI } from '@core/constants';
import type { AltaEmpresaRequest, OpcionesRegionales } from '@core/models';
import { PlataformaService, RegionalService } from '@core/services';
import { readApiError } from '@core/utils/api-error';
import { CommandKey } from '@core/utils/command-key';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { adminErrorMessage } from '../admin-errors';
import { serverFieldErrors } from '@core/utils/server-field-errors';

const UI = ADMINISTRACION_UI.PLATFORM.WIZARD;
const USER_PATTERN = /^[A-Za-z0-9_.@-]+$/;
const DEFAULT_REGIONAL = { moneda: 'USD', zonaHoraria: 'America/El_Salvador', idioma: 'es', formato: 'es-SV' };
const REGIONAL_LABELS = ADMINISTRACION_UI.REGIONAL.FIELDS;

const text = (max: number) => new FormControl('', { nonNullable: true, validators: [Validators.maxLength(max)] });
const required = (max: number, value = '') =>
  new FormControl(value, { nonNullable: true, validators: [Validators.required, notBlank, Validators.maxLength(max)] });

@Component({
  selector: 'app-company-create-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, ButtonModule, CheckboxModule, DialogModule, InputTextModule, MessageModule, SelectModule,
    FormFieldComponent,
  ],
  template: `
    <p-dialog [header]="ui.TITLE" [visible]="true" (visibleChange)="closed.emit()" [modal]="true" styleClass="dialog-md"
      [closable]="!saving()" [closeOnEscape]="!saving()">
      <p class="progress" role="status">{{ progress() }}</p>
      @if (error()) { <p-message class="form-alert" severity="error" role="alert" [text]="error()" /> }
      @switch (step()) {
        @case (0) {
          <form class="form" [formGroup]="company" (ngSubmit)="next()" novalidate>
            <div class="form-grid">
              <app-form-field [error]="fieldErrors.of('codigo')" [label]="ui.FIELDS.codigo" for="alta-codigo" [control]="company.controls.codigo" [hint]="ui.CODE_HELP">
                <input pInputText id="alta-codigo" formControlName="codigo" maxlength="20" autocomplete="off" />
              </app-form-field>
              <app-form-field [error]="fieldErrors.of('razonSocial')" [label]="ui.FIELDS.razonSocial" for="alta-razon" [control]="company.controls.razonSocial">
                <input pInputText id="alta-razon" formControlName="razonSocial" maxlength="250" />
              </app-form-field>
              <app-form-field [error]="fieldErrors.of('nombreComercial')" [label]="ui.FIELDS.nombreComercial" for="alta-comercial" [control]="company.controls.nombreComercial">
                <input pInputText id="alta-comercial" formControlName="nombreComercial" maxlength="250" />
              </app-form-field>
              <app-form-field [error]="fieldErrors.of('nit')" [label]="ui.FIELDS.nit" for="alta-nit" [control]="company.controls.nit">
                <input pInputText id="alta-nit" formControlName="nit" maxlength="20" />
              </app-form-field>
              <app-form-field [error]="fieldErrors.of('nrc')" [label]="ui.FIELDS.nrc" for="alta-nrc" [control]="company.controls.nrc">
                <input pInputText id="alta-nrc" formControlName="nrc" maxlength="20" />
              </app-form-field>
              <app-form-field [error]="fieldErrors.of('telefono')" [label]="ui.FIELDS.telefono" for="alta-telefono" [control]="company.controls.telefono">
                <input pInputText id="alta-telefono" formControlName="telefono" maxlength="30" />
              </app-form-field>
              <app-form-field [error]="fieldErrors.of('correo')" class="span-full" [label]="ui.FIELDS.correo" for="alta-correo" [control]="company.controls.correo"
                [messages]="{ email: ui.EMAIL_INVALID }">
                <input pInputText id="alta-correo" type="email" formControlName="correo" maxlength="150" />
              </app-form-field>
            </div>
            <button type="submit" class="sr-only" tabindex="-1">{{ ui.NEXT }}</button>
          </form>
        }
        @case (1) {
          <form class="form" [formGroup]="admin" (ngSubmit)="next()" novalidate>
            <label class="form-check" for="alta-con-admin">
              <p-checkbox inputId="alta-con-admin" formControlName="crear" [binary]="true" />
              <span>{{ ui.WITH_ADMIN }}</span>
            </label>
            @if (withAdmin()) {
              <app-form-field [error]="fieldErrors.of('usuario')" [label]="ui.FIELDS.usuario" for="alta-usuario" [control]="admin.controls.usuario"
                [hint]="ui.USER_HELP" [messages]="{ pattern: ui.USER_PATTERN }">
                <input pInputText id="alta-usuario" formControlName="usuario" maxlength="120" autocomplete="off" />
              </app-form-field>
              <app-form-field [error]="fieldErrors.of('correo')" [label]="ui.FIELDS.adminCorreo" for="alta-admin-correo" [control]="admin.controls.correo"
                [hint]="ui.EMAIL_HELP" [messages]="{ email: ui.EMAIL_INVALID }">
                <input pInputText id="alta-admin-correo" type="email" formControlName="correo" maxlength="254" autocomplete="off" />
              </app-form-field>
            } @else {
              <p-message severity="warn" [text]="ui.WITHOUT_ADMIN" />
            }
            <button type="submit" class="sr-only" tabindex="-1">{{ ui.NEXT }}</button>
          </form>
        }
        @default {
          <form class="form" [formGroup]="start" (ngSubmit)="next()" novalidate>
            <h3>{{ ui.WAREHOUSE }}</h3>
            <div class="form-grid">
              <app-form-field [error]="fieldErrors.of('bodegaCodigo')" [label]="ui.FIELDS.bodegaCodigo" for="alta-bod-codigo" [control]="start.controls.bodegaCodigo">
                <input pInputText id="alta-bod-codigo" formControlName="bodegaCodigo" maxlength="30" />
              </app-form-field>
              <app-form-field [error]="fieldErrors.of('bodegaNombre')" [label]="ui.FIELDS.bodegaNombre" for="alta-bod-nombre" [control]="start.controls.bodegaNombre">
                <input pInputText id="alta-bod-nombre" formControlName="bodegaNombre" maxlength="200" />
              </app-form-field>
            </div>
            <h3>{{ ui.REGIONAL }}</h3>
            @if (regionalFields().length) {
              <div class="form-grid">
                @for (field of regionalFields(); track field.name) {
                  <app-form-field [label]="field.label" [for]="'alta-' + field.name" [control]="start.controls[field.name]">
                    <p-select [inputId]="'alta-' + field.name" [formControlName]="field.name" [options]="field.options"
                      [filter]="field.options.length > 10" appendTo="body" />
                  </app-form-field>
                }
              </div>
            } @else if (optionsFailed()) {
              <p-message severity="warn" [text]="ui.REGIONAL_UNAVAILABLE" />
            }
            <p class="note">{{ ui.NOTE }}</p>
            <button type="submit" class="sr-only" tabindex="-1">{{ ui.SUBMIT }}</button>
          </form>
        }
      }
      <ng-template #footer>
        <p-button [label]="common.CANCEL" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="closed.emit()" />
        @if (step() > 0) {
          <p-button [label]="ui.BACK" severity="secondary" [outlined]="true" [disabled]="saving()" (onClick)="back()" />
        }
        <p-button [label]="step() < 2 ? ui.NEXT : ui.SUBMIT" [loading]="saving()" (onClick)="next()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .progress { margin: 0 0 1rem; color: var(--p-text-muted-color); }
    .note { margin: 1rem 0 0; color: var(--p-text-muted-color); }
    h3 { margin: 0.5rem 0; font-size: 1rem; }
  `,
})
export class CompanyCreateDialogComponent {
  private readonly service = inject(PlataformaService);
  private readonly regional = inject(RegionalService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly key = new CommandKey();

  readonly created = output<{ id: number; name: string }>();
  readonly closed = output<void>();
  readonly ui = UI;
  readonly common = ADMINISTRACION_UI.COMMON;

  readonly step = signal(0);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly withAdmin = signal(true);
  readonly optionsFailed = signal(false);
  private readonly options = signal<OpcionesRegionales | null>(null);
  readonly progress = computed(() => UI.STEP_OF(this.step() + 1, UI.STEPS.length, UI.STEPS[this.step()]));

  readonly company = new FormGroup({
    codigo: required(20),
    razonSocial: required(250),
    nombreComercial: text(250),
    nit: text(20),
    nrc: text(20),
    telefono: text(30),
    correo: new FormControl('', { nonNullable: true, validators: [Validators.email, Validators.maxLength(150)] }),
  });
  readonly admin = new FormGroup({
    crear: new FormControl(true, { nonNullable: true }),
    usuario: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(120), Validators.pattern(USER_PATTERN)],
    }),
    correo: new FormControl('', { nonNullable: true, validators: [Validators.email, Validators.maxLength(254)] }),
  });
  readonly start = new FormGroup({
    bodegaCodigo: required(30, 'BOD-01'),
    bodegaNombre: required(200, UI.WAREHOUSE_DEFAULT),
    moneda: new FormControl(DEFAULT_REGIONAL.moneda, { nonNullable: true }),
    zonaHoraria: new FormControl(DEFAULT_REGIONAL.zonaHoraria, { nonNullable: true }),
    idioma: new FormControl(DEFAULT_REGIONAL.idioma, { nonNullable: true }),
    formato: new FormControl(DEFAULT_REGIONAL.formato, { nonNullable: true }),
  });

  readonly regionalFields = computed(() => {
    const options = this.options();
    if (!options) return [];
    return [
      { name: 'moneda' as const, label: REGIONAL_LABELS.moneda, options: options.monedas },
      { name: 'zonaHoraria' as const, label: REGIONAL_LABELS.zonaHoraria, options: options.zonasHorarias },
      { name: 'idioma' as const, label: REGIONAL_LABELS.idioma, options: options.idiomas },
      { name: 'formato' as const, label: REGIONAL_LABELS.formato, options: options.formatos },
    ];
  });

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.company, this.admin, this.start]);

  constructor() {
    this.admin.controls.crear.valueChanges.pipe(takeUntilDestroyed()).subscribe(crear => {
      this.withAdmin.set(crear);
      for (const control of [this.admin.controls.usuario, this.admin.controls.correo]) {
        crear ? control.enable() : control.disable();
      }
    });
    this.regional.options().pipe(takeUntilDestroyed()).subscribe({
      next: options => this.options.set(options),
      error: () => this.optionsFailed.set(true),
    });
  }

  back(): void {
    this.error.set('');
    this.step.update(step => step - 1);
  }

  next(): void {
    if (this.saving()) return;
    const form = [this.company, this.admin, this.start][this.step()];
    if (form.invalid) {
      form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    if (this.step() < 2) this.step.update(step => step + 1);
    else this.submit();
  }

  private submit(): void {
    const request = this.request();
    this.saving.set(true);
    this.error.set('');
    this.service.create(request, this.key.for(request)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ id }) => {
        this.saving.set(false);
        this.created.emit({ id, name: request.razonSocial });
      },
      error: error => {
        if (this.fieldErrors.show(error)) focusFirstError(this.fieldInjector);
        this.saving.set(false);
        if (readApiError(error).codigo === 'CFG-030') {
          this.step.set(0);
          this.error.set(UI.DUPLICATE);
        } else {
          this.error.set(adminErrorMessage(error, UI.ERROR, UI.ERROR));
        }
      },
    });
  }

  private request(): AltaEmpresaRequest {
    const company = this.company.getRawValue();
    const admin = this.admin.getRawValue();
    const start = this.start.getRawValue();
    const optional = (value: string) => value.trim() || undefined;
    return {
      codigo: company.codigo.trim(),
      razonSocial: company.razonSocial.trim(),
      nombreComercial: optional(company.nombreComercial),
      nit: optional(company.nit),
      nrc: optional(company.nrc),
      telefono: optional(company.telefono),
      correo: optional(company.correo),
      aprovisionamiento: {
        administrador: admin.crear ? { usuario: admin.usuario.trim(), correo: optional(admin.correo) } : undefined,
        bodegaPrincipal: { codigo: start.bodegaCodigo.trim(), nombre: start.bodegaNombre.trim() },
        regional: this.options()
          ? { moneda: start.moneda, zonaHoraria: start.zonaHoraria, idioma: start.idioma, formato: start.formato }
          : undefined,
      },
    };
  }
}
