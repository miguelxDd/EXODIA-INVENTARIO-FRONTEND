import { ChangeDetectionStrategy, Component, Injector, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { MFA_STEP_UI } from '@core/constants/cuentas.constants';
import { DEFAULT_BRAND, LOGIN_UI } from '@core/constants/tenant.constants';
import { SIGN_IN_UI } from '@core/constants/ui.constants';
import type { FactorMfa } from '@core/models/cuenta.model';
import { SessionService } from '@core/services/session.service';
import { TenantService } from '@core/services/tenant.service';
import { normalizeHex, readableTextOn } from '@core/utils/appearance-theme';
import { safeReturnUrl } from '@core/utils/erp-link';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { MfaStepComponent } from '@shared/components/mfa-step/mfa-step.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { retryCountdown } from '@shared/utils/retry-countdown';

// Only the user name, never the password.
export const REMEMBERED_USER_KEY = 'exodia-remembered-user';

@Component({
  selector: 'app-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, RouterLink, InputTextModule, ButtonModule, CheckboxModule, MessageModule,
    FormFieldComponent, MfaStepComponent,
  ],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  protected readonly auth = inject(SessionService);
  protected readonly tenant = inject(TenantService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  protected readonly ui = LOGIN_UI;
  protected readonly signInUi = SIGN_IN_UI;
  protected readonly mfaUi = MFA_STEP_UI;
  protected readonly loading = signal(false);
  protected readonly showPassword = signal(false);
  protected readonly logoFailed = signal(false);
  private password = '';

  private readonly remembered = readRememberedUser();
  protected readonly form = inject(FormBuilder).nonNullable.group({
    username: [this.remembered, [Validators.required, notBlank, Validators.maxLength(120)]],
    password: ['', [Validators.required, Validators.maxLength(256)]],
  });
  protected readonly remember = inject(FormBuilder).nonNullable.control(!!this.remembered);

  protected readonly company = computed(() => this.tenant.brand()?.nombreComercial ?? '');
  protected readonly brandName = computed(() => this.company() || DEFAULT_BRAND.name);
  protected readonly logo = computed(() =>
    this.logoFailed() ? null : this.tenant.assetUrl(this.tenant.brand()?.logo));
  protected readonly textOnBrand = computed(() =>
    readableTextOn(normalizeHex(this.tenant.brand()?.colorPrimario) ?? DEFAULT_BRAND.color));
  protected readonly unknownTenant = computed(() =>
    this.tenant.status() === 'unknown' ? LOGIN_UI.UNKNOWN_TENANT(this.tenant.subdomain!) : '');

  protected readonly wait = retryCountdown(this.auth.retryAt, () => {
    this.auth.retryAt.set(0);
    this.auth.notice.set('');
  });

  protected async submit(): Promise<void> {
    if (this.loading() || this.auth.closing() || this.wait()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    this.loading.set(true);
    const { username, password } = this.form.getRawValue();
    const success = await this.auth.login(username, password);
    this.password = password;
    this.form.controls.password.reset();
    this.form.markAsUntouched();
    this.loading.set(false);
    if (success || this.auth.mfaPending()) rememberUser(this.remember.value ? username.trim() : '');
    if (success) await this.enter();
  }

  protected async verify(factor: FactorMfa): Promise<void> {
    if (this.loading() || this.wait()) return;
    this.loading.set(true);
    const success = await this.auth.completeMfa(factor);
    this.loading.set(false);
    if (success) await this.enter();
  }

  protected async cancelMfa(): Promise<void> {
    this.auth.cancelMfa();
    // The second factor of the company of the address was declined: the session already open stays.
    if (this.auth.active?.()) await this.navigate();
  }

  private async enter(): Promise<void> {
    const subdomain = this.tenant.subdomain;
    if (subdomain && this.tenant.brand() && !(await this.openTenantCompany(subdomain))) return;
    await this.navigate();
  }

  /** Signing in at a company's address opens that company; false while its second factor is missing. */
  private async openTenantCompany(subdomain: string): Promise<boolean> {
    const password = this.password;
    this.password = '';
    this.loading.set(true);
    try {
      const companies = await this.auth.companies();
      if (!companies.some(c => c.subdominio)) return true;
      const target = companies.find(c => c.subdominio === subdomain);
      const name = this.company();
      if (!target) return this.note(LOGIN_UI.NOT_MEMBER(name));
      if (target.actual) return true;
      if (target.accesible === false) return this.note(LOGIN_UI.NOT_ENTERED(name));
      let result = target.requiereClave ? 'password' : await this.auth.switchCompany(target.id);
      if (result === 'password' && password) {
        const entered = await this.auth.login(this.auth.username(), password, target.id);
        result = entered ? 'done' : this.auth.mfaPending() ? 'mfa' : 'failed';
      }
      if (result === 'mfa') return false;
      return result === 'done' || this.note(LOGIN_UI.NOT_ENTERED(name));
    } catch {
      return this.note(LOGIN_UI.NOT_ENTERED(this.company()));
    } finally {
      this.loading.set(false);
    }
  }

  private note(message: string): true {
    this.auth.deniedNotice.set(message);
    return true;
  }

  private async navigate(): Promise<void> {
    const back = safeReturnUrl(this.route.snapshot.queryParamMap.get('volver'));
    await this.router.navigateByUrl(back ?? '/inicio', { replaceUrl: true });
  }
}

function readRememberedUser(): string {
  try {
    return window.localStorage.getItem(REMEMBERED_USER_KEY) ?? '';
  } catch {
    return '';
  }
}

function rememberUser(username: string): void {
  try {
    if (username) window.localStorage.setItem(REMEMBERED_USER_KEY, username);
    else window.localStorage.removeItem(REMEMBERED_USER_KEY);
  } catch {
    // Storage may be unavailable; the sign-in does not depend on it.
  }
}
