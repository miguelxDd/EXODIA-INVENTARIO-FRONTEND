import { ChangeDetectionStrategy, Component, Injector, computed, inject, input, model, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { API } from '@core/constants/api.constants';
import { COMPANY_STATE, SWITCHER_UI } from '@core/constants/tenant.constants';
import type { FactorMfa } from '@core/models/cuenta.model';
import { type CompanyMembership, SessionService } from '@core/services/session.service';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { MfaStepComponent } from '@shared/components/mfa-step/mfa-step.component';
import { focusFirstError } from '@shared/forms/focus-first-error';

interface CompanyOption {
  readonly id: number;
  readonly name: string;
  readonly code: string;
  readonly initials: string;
  readonly logo: string | null;
  readonly current: boolean;
  readonly last: boolean;
  readonly blocked: boolean;
  readonly preferred: boolean;
  readonly needsPassword: boolean;
  readonly tags: readonly { value: string; severity: 'success' | 'info' | 'warn' | 'danger' | 'secondary' }[];
}

/** Picks another company of the account; asks only for what that company requires. */
@Component({
  selector: 'app-switch-company-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, ButtonModule, DialogModule, InputTextModule, MessageModule, SkeletonModule, TagModule,
    FormFieldComponent, MfaStepComponent,
  ],
  template: `
    <p-dialog [header]="ui.TITLE" [visible]="visible()" (visibleChange)="close()" (onShow)="load()"
      [modal]="true" [draggable]="false" styleClass="dialog-sm">
      @if (session.mfaPending()) {
        <app-mfa-step idPrefix="switch" [loading]="busy() !== null" [error]="session.notice()"
          (verify)="verify($event)" (cancelled)="session.cancelMfa()" />
      } @else if (passwordFor(); as company) {
        <form class="form" (submit)="$event.preventDefault(); submit()" novalidate>
          <p class="field-hint">{{ ui.PASSWORD_HINT(company.name) }}</p>
          <app-form-field [label]="ui.PASSWORD" for="switch-password" [control]="password" [error]="error()"
            [messages]="{ required: ui.PASSWORD_REQUIRED }">
            <input pInputText id="switch-password" type="password" [formControl]="password"
              autocomplete="current-password" maxlength="256" />
          </app-form-field>
          <div class="form-actions">
            <p-button type="button" [label]="ui.BACK" severity="secondary" [text]="true" (onClick)="back()" />
            <p-button type="submit" [label]="ui.SUBMIT" [loading]="busy() !== null" />
          </div>
        </form>
      } @else {
        <p class="field-hint">{{ ui.HINT }}</p>
        @if (loading()) {
          <div class="list" role="status" [attr.aria-label]="ui.LOADING">
            <p-skeleton height="3.5rem" /><p-skeleton height="3.5rem" />
          </div>
        } @else if (loadError()) {
          <div role="alert">
            <p-message severity="error" [text]="ui.LOAD_ERROR" />
            <p-button class="retry" [label]="ui.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
          </div>
        } @else {
          @if (error()) { <p-message severity="error" role="alert">{{ error() }}</p-message> }
          <ul class="list" [attr.aria-label]="ui.LIST">
            @for (company of companies(); track company.id) {
              <li>
                <button type="button" class="company" [class.company--current]="company.current"
                  [class.company--preferred]="company.preferred" [disabled]="company.blocked || company.current || busy() !== null"
                  [attr.aria-current]="company.current ? 'true' : null" (click)="choose(company)">
                  <span class="mark" aria-hidden="true">
                    {{ company.initials }}
                    @if (company.logo && !broken().has(company.id)) {
                      <img [src]="company.logo" alt="" (error)="markBroken(company.id)" />
                    }
                  </span>
                  <span class="text">
                    <strong>{{ company.name }}</strong>
                    @if (company.code) { <small>{{ company.code }}</small> }
                    <span class="tags">
                      @for (tag of company.tags; track tag.value) { <p-tag [value]="tag.value" [severity]="tag.severity" /> }
                    </span>
                    @if (company.blocked) { <small>{{ ui.NOT_ACCESSIBLE }}</small> }
                  </span>
                  <i [class]="busy() === company.id ? 'pi pi-spin pi-spinner' : 'pi pi-chevron-right'" aria-hidden="true"></i>
                </button>
              </li>
            } @empty {
              <li class="empty-msg">{{ ui.EMPTY }}</li>
            }
          </ul>
        }
        <div class="form-actions">
          <p-button type="button" [label]="ui.CLOSE" severity="secondary" [text]="true" (onClick)="close()" />
        </div>
      }
    </p-dialog>
  `,
  styles: `
    .retry { display: inline-block; margin-top: .75rem; }
    .list { display: flex; flex-direction: column; gap: .5rem; margin: .75rem 0; padding: 0; list-style: none; }
    .company {
      display: flex; align-items: center; gap: .75rem; width: 100%; padding: .65rem .75rem; text-align: left;
      background: transparent; color: inherit; font: inherit; cursor: pointer;
      border: 1px solid var(--panel-border); border-radius: var(--radius-sm);
    }
    .company:hover:not(:disabled) { background: var(--p-content-hover-background); }
    .company:disabled { cursor: default; }
    .company--current, .company--preferred { border-color: var(--p-primary-color); }
    .mark {
      position: relative; display: grid; place-items: center; flex: 0 0 2.5rem; height: 2.5rem; overflow: hidden;
      border-radius: var(--radius-sm); font-weight: 700; background: var(--p-content-hover-background);
    }
    .mark img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; background: #fff; }
    .text { display: flex; flex-direction: column; gap: .15rem; flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .text small { color: var(--p-text-muted-color); }
    .tags { display: flex; flex-wrap: wrap; gap: .25rem; }
    .tags:empty { display: none; }
  `,
})
export class SwitchCompanyDialogComponent {
  readonly session = inject(SessionService);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  readonly ui = SWITCHER_UI;
  readonly visible = model(false);
  /** Company a link asks for; listed first and highlighted. */
  readonly preferred = input<number | null>(null);
  readonly returnUrl = input('/inicio');

  readonly loading = signal(false);
  readonly loadError = signal(false);
  readonly busy = signal<number | null>(null);
  readonly error = signal('');
  readonly passwordFor = signal<CompanyOption | null>(null);
  readonly broken = signal<ReadonlySet<number>>(new Set());
  readonly password = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  private readonly list = signal<readonly CompanyMembership[]>([]);

  readonly companies = computed(() => this.list()
    .map((company, index) => this.option(company, index))
    .sort((a, b) => Number(b.current) - Number(a.current) || Number(b.preferred) - Number(a.preferred)));

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(false);
    this.error.set('');
    try {
      this.list.set(await this.session.companies());
    } catch {
      this.loadError.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  async choose(company: CompanyOption): Promise<void> {
    if (this.busy() !== null) return;
    this.error.set('');
    if (company.needsPassword) return this.askPassword(company);
    this.busy.set(company.id);
    const result = await this.session.switchCompany(company.id);
    this.busy.set(null);
    if (result === 'password') this.askPassword(company);
    else if (result === 'failed') this.error.set(this.session.notice());
    else if (result === 'done') await this.leave();
  }

  async submit(): Promise<void> {
    const company = this.passwordFor();
    if (!company || this.busy() !== null) return;
    this.error.set('');
    if (this.password.invalid) {
      this.password.markAsTouched();
      focusFirstError(this.injector);
      return;
    }
    this.busy.set(company.id);
    const success = await this.session.login(this.session.username(), this.password.value, company.id);
    this.busy.set(null);
    this.password.reset();
    if (success) await this.leave();
    else if (!this.session.mfaPending()) this.error.set(this.session.notice());
  }

  async verify(factor: FactorMfa): Promise<void> {
    if (this.busy() !== null) return;
    this.busy.set(0);
    const success = await this.session.completeMfa(factor);
    this.busy.set(null);
    if (success) await this.leave();
    else if (!this.session.mfaPending()) {
      this.passwordFor.set(null);
      this.error.set(this.session.notice());
    }
  }

  back(): void {
    this.passwordFor.set(null);
    this.password.reset();
    this.error.set('');
  }

  close(): void {
    this.session.cancelMfa();
    this.back();
    this.visible.set(false);
  }

  markBroken(id: number): void {
    this.broken.update(ids => new Set(ids).add(id));
  }

  private askPassword(company: CompanyOption): void {
    this.password.reset();
    this.passwordFor.set(company);
  }

  private async leave(): Promise<void> {
    this.close();
    await this.router.navigateByUrl(this.returnUrl(), { replaceUrl: true });
  }

  private option(company: CompanyMembership, index: number): CompanyOption {
    const name = company.nombre ?? this.ui.UNNAMED(index + 1);
    const current = company.actual ?? company.id === this.session.companyId();
    const tags: CompanyOption['tags'][number][] = [];
    if (current) tags.push({ value: this.ui.CURRENT, severity: 'info' });
    if (company.ultima && !current) tags.push({ value: this.ui.LAST, severity: 'secondary' });
    if (company.estado && company.estado !== 'ACTIVA') {
      const { label, severity } = COMPANY_STATE[company.estado];
      tags.push({ value: label, severity });
    }
    if (company.soloLectura) tags.push({ value: this.ui.READ_ONLY, severity: 'warn' });
    if (company.requiereClave && !current) tags.push({ value: this.ui.NEEDS_PASSWORD, severity: 'secondary' });
    return {
      id: company.id, name, current, tags, code: company.codigo ?? '',
      initials: name.slice(0, 2).toUpperCase(),
      logo: company.subdominio
        ? `${API.BASE_URL}${API.PUBLIC_BRAND}/icono?subdominio=${company.subdominio}&tamano=180` : null,
      last: company.ultima ?? false,
      blocked: company.accesible === false,
      preferred: company.id === this.preferred(),
      needsPassword: company.requiereClave ?? false,
    };
  }
}
