import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { ACCOUNT_UI } from '@core/constants/cuentas.constants';
import { FORM_UI } from '@core/constants/form.constants';
import type { CuentaResponse } from '@core/models/cuenta.model';
import { CuentaService } from '@core/services/cuenta.service';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { trimmedPattern } from '@shared/forms/form-validators';
import { AccountNavComponent } from './account-nav.component';
import { accountError } from './account-error';
import { serverFieldErrors } from '@core/utils/server-field-errors';

const CODE_MS = 15 * 60_000;
const EMAIL = /^[^@\s<>,;"]{1,64}@[^@\s<>,;"]{1,189}\.[^@\s<>,;".]{2,}$/;

@Component({
  selector: 'app-perfil-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, ButtonModule, InputTextModule, MessageModule, ProgressSpinnerModule, TagModule,
    FormFieldComponent, AccountNavComponent,
  ],
  template: `
    <div class="page-header"><div><h1>{{ ui.PROFILE_TITLE }}</h1><p>{{ ui.PROFILE_SUBTITLE }}</p></div></div>
    <app-account-nav />

    @if (account(); as me) {
      <section class="surface-panel" aria-labelledby="name-title">
        <h2 id="name-title">{{ ui.USER }}: {{ me.usuario }}</h2>
        <form class="form" (submit)="$event.preventDefault(); saveName()" novalidate>
          <app-form-field [error]="fieldErrors.of('nombre')" [label]="ui.NAME" for="account-name" [control]="name">
            <input pInputText id="account-name" [formControl]="name" maxlength="120" autocomplete="name" />
          </app-form-field>
          @if (nameError()) { <p-message severity="error" role="alert">{{ nameError() }}</p-message> }
          @if (nameSaved()) { <p-message severity="success" role="status">{{ ui.NAME_SAVED }}</p-message> }
          <div><p-button type="submit" [label]="ui.NAME_SAVE" [loading]="savingName()" /></div>
        </form>
      </section>

      <section class="surface-panel" aria-labelledby="email-title">
        <h2 id="email-title">{{ ui.EMAIL_SECTION }}</h2>
        <p class="field-hint">{{ ui.EMAIL_SECTION_HELP }}</p>
        @if (me.correo) {
          <p class="account-actions">
            <strong>{{ me.correo }}</strong>
            <p-tag [value]="me.correoVerificado ? ui.EMAIL_VERIFIED : ui.EMAIL_UNVERIFIED" [severity]="me.correoVerificado ? 'success' : 'warn'" />
          </p>
        } @else if (!me.correoPendiente) {
          <p>{{ ui.EMAIL_NONE }}</p>
        }
        @if (me.correoPendiente && !codeStep()) {
          <p class="account-actions">
            <span>{{ ui.EMAIL_PENDING(me.correoPendiente) }}</span>
            <p-button type="button" [label]="ui.EMAIL_ENTER_CODE" [link]="true" (onClick)="codeStep.set(true)" />
          </p>
        }
        @if (emailDone()) { <p-message severity="success" role="status">{{ ui.EMAIL_VERIFIED_OK }}</p-message> }

        @if (codeStep()) {
          <form class="form" (submit)="$event.preventDefault(); verify()" novalidate>
            @if (me.correoPendiente) { <p role="status">{{ ui.EMAIL_CODE_SENT(me.correoPendiente) }}</p> }
            @if (expiry(); as left) { <p class="field-hint">{{ left }}</p> }
            <app-form-field [error]="fieldErrors.of('codigo')" [label]="ui.EMAIL_CODE" for="account-code" [control]="code">
              <input pInputText id="account-code" [formControl]="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" />
            </app-form-field>
            @if (emailError()) { <p-message severity="error" role="alert">{{ emailError() }}</p-message> }
            <div class="account-actions">
              <p-button type="submit" [label]="ui.EMAIL_VERIFY" [loading]="savingEmail()" />
              <p-button type="button" [label]="ui.EMAIL_ANOTHER" severity="secondary" [text]="true" (onClick)="anotherCode()" />
            </div>
          </form>
        } @else {
          <form class="form" (submit)="$event.preventDefault(); sendCode()" novalidate>
            <app-form-field [error]="fieldErrors.of('correo')" [label]="ui.EMAIL" for="account-email" [control]="email" [messages]="{ pattern: emailPatternError }">
              <input pInputText id="account-email" type="email" [formControl]="email" maxlength="254" autocomplete="email" />
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('clave')" [label]="ui.CURRENT_PASSWORD" for="account-password" [control]="password">
              <input pInputText id="account-password" type="password" [formControl]="password" autocomplete="current-password" maxlength="256" />
            </app-form-field>
            @if (emailError()) { <p-message severity="error" role="alert">{{ emailError() }}</p-message> }
            <div><p-button type="submit" [label]="ui.EMAIL_SEND" [loading]="savingEmail()" /></div>
          </form>
        }
      </section>
    } @else if (loadError()) {
      <p-message severity="error" [text]="loadError()" />
      <p-button [label]="ui.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
    } @else {
      <div class="loading-center" role="status" [attr.aria-label]="ui.LOADING"><p-progressSpinner strokeWidth="3" /></div>
    }
  `,
})
export class PerfilPageComponent {
  private readonly service = inject(CuentaService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  readonly ui = ACCOUNT_UI;
  readonly emailPatternError = FORM_UI.ERRORS.EMAIL;

  readonly account = signal<CuentaResponse | null>(null);
  readonly loadError = signal('');
  readonly savingName = signal(false);
  readonly nameSaved = signal(false);
  readonly nameError = signal('');
  readonly codeStep = signal(false);
  readonly savingEmail = signal(false);
  readonly emailError = signal('');
  readonly emailDone = signal(false);
  private readonly expiresAt = signal(0);
  private readonly now = signal(Date.now());

  readonly expiry = computed(() => {
    const until = this.expiresAt();
    if (!until) return '';
    const seconds = Math.ceil((until - this.now()) / 1000);
    if (seconds <= 0) return ACCOUNT_UI.EMAIL_CODE_EXPIRED;
    return ACCOUNT_UI.EMAIL_CODE_EXPIRES(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
  });

  readonly name = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(120)] });
  readonly email = new FormControl('', { nonNullable: true, validators: [Validators.required, trimmedPattern(EMAIL)] });
  readonly password = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  readonly code = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^\d{6}$/)] });
  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.name, this.email, this.password, this.code]);

  constructor() {
    const clock = setInterval(() => { if (this.expiresAt()) this.now.set(Date.now()); }, 1000);
    this.destroyRef.onDestroy(() => clearInterval(clock));
    this.load();
  }

  load(): void {
    this.loadError.set('');
    this.service.account().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: account => this.show(account),
      error: error => this.loadError.set(accountError(error) || this.ui.LOAD_ERROR),
    });
  }

  saveName(): void {
    if (this.savingName() || this.name.invalid) return;
    this.savingName.set(true);
    this.nameSaved.set(false);
    this.nameError.set('');
    this.service.rename(this.name.value.trim()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: account => {
        this.show(account);
        this.savingName.set(false);
        this.nameSaved.set(true);
      },
      error: error => {
        if (this.fieldErrors.show(error)) focusFirstError(this.fieldInjector);
        this.savingName.set(false);
        this.nameError.set(accountError(error));
      },
    });
  }

  sendCode(): void {
    if (this.savingEmail() || !this.check(this.email, this.password)) return;
    this.savingEmail.set(true);
    this.emailError.set('');
    this.emailDone.set(false);
    const correo = this.email.value.trim().toLowerCase();
    this.service.requestEmailCode(correo, this.password.value).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.password.reset('');
        this.email.reset('');
        this.account.update(me => me && { ...me, correoPendiente: correo });
        this.now.set(Date.now());
        this.expiresAt.set(Date.now() + CODE_MS);
        this.codeStep.set(true);
        this.savingEmail.set(false);
      },
      error: error => this.emailFailed(error, {
        'ACC-010': this.ui.WRONG_PASSWORD, 'ACC-050': this.ui.EMAIL_IN_USE, 'ACC-012': this.ui.EMAIL_LIMIT,
      }),
    });
  }

  verify(): void {
    if (this.savingEmail() || !this.check(this.code)) return;
    this.savingEmail.set(true);
    this.emailError.set('');
    this.service.verifyEmail(this.code.value).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.savingEmail.set(false);
        this.closeCodeStep();
        this.emailDone.set(true);
        this.load();
      },
      error: error => this.emailFailed(error, { 'ACC-051': this.ui.EMAIL_CODE_INVALID, 'ACC-050': this.ui.EMAIL_IN_USE }),
    });
  }

  anotherCode(): void {
    this.closeCodeStep();
  }

  private closeCodeStep(): void {
    this.codeStep.set(false);
    this.expiresAt.set(0);
    this.code.reset('');
    this.emailError.set('');
  }

  private show(account: CuentaResponse): void {
    this.account.set(account);
    this.name.setValue(account.nombre ?? '');
  }

  private emailFailed(error: unknown, byCode: Record<string, string>): void {
    if (this.fieldErrors.show(error)) focusFirstError(this.fieldInjector);
    this.savingEmail.set(false);
    this.emailError.set(accountError(error, byCode));
  }

  private check(...controls: FormControl<string>[]): boolean {
    if (controls.every(control => control.valid)) return true;
    controls.forEach(control => control.markAsTouched());
    focusFirstError(this.injector);
    return false;
  }
}
