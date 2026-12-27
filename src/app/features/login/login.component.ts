import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { AUTH_MESSAGES } from '@core/constants';
import { SessionService } from '@core/services/session.service';
import { safeReturnUrl } from '@core/utils/erp-link';

@Component({
  selector: 'app-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, InputTextModule, ButtonModule, MessageModule],
  template: `
    <main>
      <section aria-labelledby="title">
        <header><i class="pi pi-box" aria-hidden="true"></i> EXODIA <span>ERP</span></header>
        <h1 id="title">Iniciar sesión</h1>
        <p>Usa la cuenta que te asignó tu empresa.</p>
        <form [formGroup]="form" (ngSubmit)="submit()" [attr.aria-busy]="loading()">
          <label for="username">Usuario</label>
          <input pInputText id="username" formControlName="username" autocomplete="username"
            [readOnly]="loading()" required maxlength="120" />
          <label for="password">Contraseña</label>
          <input pInputText id="password" type="password" formControlName="password"
            [readOnly]="loading()" autocomplete="current-password" required maxlength="256" />
          @if (wait(); as blocked) {
            <p-message severity="error" role="alert">{{ blocked.message }}</p-message>
            <p class="countdown" aria-hidden="true">{{ blocked.countdown }}</p>
          } @else if (submitted() && form.invalid) {
            <p-message severity="warn">Completa el usuario y la contraseña.</p-message>
          } @else if (auth.notice()) {
            <p-message severity="error" role="alert">{{ auth.notice() }}</p-message>
          }
          <p-button type="submit" label="Entrar" [fluid]="true" [loading]="loading()"
            [disabled]="loading() || auth.closing() || !!wait()" />
        </form>
      </section>
    </main>
  `,
  styles: [`
    main { min-height: 100dvh; display: grid; place-items: center; padding: var(--space-md); }
    section {
      width: min(100%, 26rem); min-width: 0; padding: clamp(1.25rem, 5vw, 2.25rem);
      background: var(--panel-background); border: 1px solid var(--panel-border);
      box-shadow: var(--panel-shadow); border-radius: var(--radius-lg);
    }
    header { display: flex; align-items: center; font-weight: 800; gap: .65rem; }
    header i { padding: .6rem; background: var(--brand-primary); color: var(--p-primary-contrast-color); border-radius: var(--radius-sm); }
    header span { font-weight: 500; border-left: 1px solid var(--panel-border); padding-left: .65rem; }
    h1 { margin: 2rem 0 .4rem; font: 700 1.7rem var(--font-display); }
    p, header span { color: var(--p-text-muted-color); font-size: .92rem; }
    p { margin: 0 0 .75rem; line-height: 1.5; }
    form { display: grid; grid-template-columns: minmax(0,1fr); gap: .5rem; }
    label { font-size: .9rem; font-weight: 600; margin-top: .85rem; }
    input { width: 100%; min-height: 2.8rem; }
    p-button, p-message { margin-top: 1rem; }
    .countdown { margin: 0; font-variant-numeric: tabular-nums; }
  `],
})
export class LoginComponent {
  protected readonly auth = inject(SessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly submitted = signal(false);
  protected readonly loading = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    username: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(120)]],
    password: ['', [Validators.required, Validators.maxLength(256)]],
  });

  private readonly now = signal(Date.now());
  protected readonly wait = computed(() => {
    const seconds = Math.ceil((this.auth.retryAt() - this.now()) / 1000);
    if (seconds <= 0) return null;
    return {
      message: AUTH_MESSAGES.RATE_LIMITED(Math.ceil(seconds / 60)),
      countdown: AUTH_MESSAGES.RETRY_IN(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`),
    };
  });
  private timer?: ReturnType<typeof setInterval>;

  constructor() {
    effect(() => {
      const until = this.auth.retryAt();
      clearInterval(this.timer);
      this.now.set(Date.now());
      if (until <= Date.now()) return;
      this.timer = setInterval(() => {
        this.now.set(Date.now());
        if (Date.now() < until) return;
        clearInterval(this.timer);
        this.auth.retryAt.set(0);
        this.auth.notice.set('');
      }, 1000);
    });
    inject(DestroyRef).onDestroy(() => clearInterval(this.timer));
  }

  protected async submit(): Promise<void> {
    if (this.loading() || this.auth.closing() || this.wait()) return;
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    const { username, password } = this.form.getRawValue();
    const success = await this.auth.login(username, password);
    this.form.controls.password.reset();
    this.submitted.set(false);
    this.form.markAsUntouched();
    this.loading.set(false);
    if (success) {
      const back = safeReturnUrl(this.route.snapshot.queryParamMap.get('volver'));
      await this.router.navigateByUrl(back ?? '/inicio', { replaceUrl: true });
    }
  }
}
