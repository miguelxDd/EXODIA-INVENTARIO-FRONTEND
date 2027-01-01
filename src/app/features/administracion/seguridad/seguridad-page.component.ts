import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { SECURITY_POLICY_UI } from '@core/constants/cuentas.constants';
import type { ExigenciaMfaPolitica, PoliticaResponse, RevocacionPolitica } from '@core/models/cuenta.model';
import { PoliticaService } from '@core/services/politica.service';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { readApiError } from '@core/utils/api-error';
import { adminErrorMessage } from '../admin-errors';
import { serverFieldErrors } from '@core/utils/server-field-errors';

@Component({
  selector: 'app-seguridad-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [
    ReactiveFormsModule, RouterLink, ButtonModule, ConfirmDialogModule, InputNumberModule, MessageModule,
    ProgressSpinnerModule, SelectModule, ToggleSwitchModule, FormFieldComponent,
  ],
  template: `
    <p-confirmDialog />
    <div class="page-header"><div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div></div>

    @if (loading()) {
      <div class="loading-center" role="status" [attr.aria-label]="ui.LOADING"><p-progressSpinner strokeWidth="3" /></div>
    } @else if (loadError()) {
      <p-message severity="error" [text]="loadError()" />
      <p-button [label]="ui.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
    } @else {
      <section class="surface-panel">
        <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <app-form-field [error]="fieldErrors.of('mfa')" [label]="ui.MFA" for="policy-mfa" [control]="form.controls.mfa" [hint]="ui.MFA_HELP">
            <p-select inputId="policy-mfa" formControlName="mfa" [options]="options" optionLabel="label" optionValue="value" appendTo="body" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('mfaGraciaDias')" [label]="ui.GRACE" for="policy-grace" [control]="form.controls.mfaGraciaDias" [hint]="ui.GRACE_HELP"
            [messages]="{ required: ui.GRACE_RANGE, min: ui.GRACE_RANGE, max: ui.GRACE_RANGE }">
            <p-inputNumber inputId="policy-grace" formControlName="mfaGraciaDias" [useGrouping]="false" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('duracionSesionMinutos')" [label]="ui.SESSION" for="policy-session" [control]="form.controls.duracionSesionMinutos" [hint]="ui.SESSION_HELP"
            [messages]="{ min: ui.SESSION_RANGE, max: ui.SESSION_RANGE }">
            <p-inputNumber inputId="policy-session" formControlName="duracionSesionMinutos" [useGrouping]="false" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('revocacion')" [label]="ui.REVOCATION" for="policy-revocation" [control]="form.controls.revocacion" [hint]="ui.REVOCATION_HELP">
            <p-select inputId="policy-revocation" formControlName="revocacion" [options]="revocationOptions" optionLabel="label" optionValue="value" appendTo="body" />
          </app-form-field>
          <div>
            <label class="form-check" for="policy-switch">
              <p-toggleswitch inputId="policy-switch" formControlName="cambioSinClave" />
              <span>{{ ui.SWITCH }}</span>
            </label>
            <small class="field-hint">{{ ui.SWITCH_HELP }}</small>
          </div>
          @if (error()) { <p-message severity="error" role="alert">{{ error() }}</p-message> }
          @if (needsOwnMfa()) { <a class="auth-link" routerLink="/cuenta/seguridad">{{ ui.ACTIVATE_MINE }}</a> }
          @if (saved()) { <p-message severity="success" role="status">{{ ui.SAVED }}</p-message> }
          <div><p-button type="submit" [label]="ui.SAVE" [loading]="saving()" /></div>
        </form>
      </section>
    }
  `,
})
export class SeguridadPageComponent {
  private readonly service = inject(PoliticaService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  readonly ui = SECURITY_POLICY_UI;
  readonly options = [...SECURITY_POLICY_UI.MFA_OPTIONS];
  readonly revocationOptions = [...SECURITY_POLICY_UI.REVOCATION_OPTIONS];

  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly saving = signal(false);
  readonly saved = signal(false);
  readonly error = signal('');
  readonly needsOwnMfa = signal(false);
  private current: PoliticaResponse | null = null;

  readonly form = new FormGroup({
    mfa: new FormControl<ExigenciaMfaPolitica>('NINGUNO', { nonNullable: true, validators: [Validators.required] }),
    mfaGraciaDias: new FormControl<number | null>(7, [Validators.required, Validators.min(0), Validators.max(30)]),
    duracionSesionMinutos: new FormControl<number | null>(null, [Validators.min(15), Validators.max(1440)]),
    revocacion: new FormControl<RevocacionPolitica>('AL_RESTRINGIR', { nonNullable: true }),
    cambioSinClave: new FormControl(true, { nonNullable: true }),
  });

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.service.policy().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: policy => {
        this.show(policy);
        this.loading.set(false);
      },
      error: error => {
        this.loadError.set(adminErrorMessage(error, this.ui.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }

  submit(): void {
    if (this.saving() || !this.current) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const { mfa, mfaGraciaDias } = this.form.getRawValue();
    // Only asking more people for it can lock somebody out.
    if (mfa !== 'NINGUNO' && mfa !== this.current.mfa) {
      this.confirmation.confirm({
        header: this.ui.CONFIRM_HEADER,
        message: this.ui.CONFIRM(mfaGraciaDias ?? 0),
        icon: 'pi pi-exclamation-triangle',
        acceptLabel: this.ui.CONFIRM_ACCEPT,
        rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
        accept: () => this.save(),
      });
      return;
    }
    this.save();
  }

  private save(): void {
    const { mfa, mfaGraciaDias, duracionSesionMinutos, revocacion, cambioSinClave } = this.form.getRawValue();
    this.saving.set(true);
    this.saved.set(false);
    this.error.set('');
    this.needsOwnMfa.set(false);
    this.service.savePolicy(
      { mfa, mfaGraciaDias: mfaGraciaDias!, duracionSesionMinutos, revocacion, cambioSinClave }, this.current!.version)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: policy => {
          this.show(policy);
          this.saving.set(false);
          this.saved.set(true);
        },
        error: error => this.fail(error),
      });
  }

  private fail(error: unknown): void {
    if (this.fieldErrors.show(error)) focusFirstError(this.fieldInjector);
    this.saving.set(false);
    const { codigo, estado } = readApiError(error);
    if (codigo === 'ACC-057') {
      this.needsOwnMfa.set(true);
      this.error.set(this.ui.ACTOR_WITHOUT_MFA);
    } else if (codigo === 'ACC-033') {
      this.error.set(this.ui.CONFLICT);
      this.load();
    } else if (codigo === 'ACC-006') {
      this.error.set(this.ui.MFA_UNAVAILABLE);
    } else {
      this.error.set(estado === 400 || estado === 422 ? this.ui.INVALID : adminErrorMessage(error, this.ui.SAVE_ERROR));
    }
  }

  private show(policy: PoliticaResponse): void {
    this.current = policy;
    this.form.reset({
      mfa: policy.mfa, mfaGraciaDias: policy.mfaGraciaDias, duracionSesionMinutos: policy.duracionSesionMinutos,
      revocacion: policy.revocacion ?? 'AL_RESTRINGIR',
      cambioSinClave: policy.cambioSinClave ?? true,
    });
  }
}
