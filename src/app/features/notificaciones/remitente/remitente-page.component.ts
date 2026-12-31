import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { IDIOMA_OPTIONS, NOTIFICACIONES_UI, SMTP_SEGURIDAD_OPTIONS } from '@core/constants';
import type { Remitente, RemitenteCambio, SeguridadSmtp } from '@core/models';
import { NotificacionService, SessionService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { errorStatus, notificacionError } from '../notificaciones-errors';
import { serverFieldErrors } from '@core/utils/server-field-errors';

const UI = NOTIFICACIONES_UI.SENDER;
const COMMON = NOTIFICACIONES_UI.COMMON;
const text = (...validators: typeof Validators.required[]) => new FormControl('', { nonNullable: true, validators });

@Component({
  selector: 'app-remitente-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe, ReactiveFormsModule, RouterLink, ButtonModule, CheckboxModule, InputNumberModule, InputTextModule,
    MessageModule, ProgressSpinnerModule, SelectModule, FormFieldComponent, FormSectionComponent,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
    </div>

    @if (loading()) {
      <div class="loading-center" role="status"><p-progressSpinner strokeWidth="3" [ariaLabel]="ui.TITLE" /></div>
    } @else if (loadError()) {
      <div class="note" role="alert">
        <p-message severity="error" [text]="loadError()" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
      </div>
    } @else {
      <div class="form-page sender">
        @if (!canWrite()) { <p class="muted">{{ common.READ_ONLY }}</p> }

        <form class="form" [formGroup]="form" (ngSubmit)="save()">
          <app-form-section [heading]="ui.DATA" [level]="2" [panel]="true">
            @if (conflict()) {
              <div class="note" role="alert">
                <p-message severity="warn" [text]="common.CONFLICT" />
                <p-button type="button" [label]="common.LOAD_CURRENT" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
              </div>
            } @else if (saveError()) {
              <p-message severity="error" role="alert" [text]="saveError()" />
            }
            @if (saved()) { <p-message severity="success" role="status" [text]="ui.SAVED" /> }
            <div class="form-grid">
              <app-form-field [error]="fieldErrors.of('nombre')" [label]="ui.NAME" for="sender-name" [control]="form.controls.nombre">
                <input pInputText id="sender-name" formControlName="nombre" maxlength="120" />
              </app-form-field>
              <app-form-field [error]="fieldErrors.of('correoRespuesta')" [label]="ui.REPLY_TO" for="sender-reply" [control]="form.controls.correoRespuesta">
                <input pInputText id="sender-reply" type="email" formControlName="correoRespuesta" maxlength="254" />
              </app-form-field>
              <app-form-field [error]="fieldErrors.of('idioma')" [label]="ui.LANGUAGE" for="sender-language">
                <p-select inputId="sender-language" formControlName="idioma" [options]="languages" optionLabel="label" optionValue="value" appendTo="body" />
              </app-form-field>
            </div>
            <div class="form-check">
              <p-checkbox inputId="sender-own" formControlName="servidorPropio" [binary]="true" />
              <label for="sender-own">{{ ui.OWN_SERVER }}</label>
            </div>
            <p class="muted">{{ ui.OWN_SERVER_HINT }}</p>
            @if (ownServer()) {
              <div class="form-grid" formGroupName="smtp">
                <app-form-field [error]="fieldErrors.of('smtp.host')" [label]="ui.HOST" for="smtp-host" [control]="form.controls.smtp.controls.host">
                  <input pInputText id="smtp-host" formControlName="host" maxlength="253" autocomplete="off" />
                </app-form-field>
                <app-form-field [error]="fieldErrors.of('smtp.puerto')" [label]="ui.PORT" for="smtp-port" [hint]="ui.PORT_HINT" [control]="form.controls.smtp.controls.puerto">
                  <p-inputnumber inputId="smtp-port" formControlName="puerto" [useGrouping]="false" [min]="1" [max]="65535" />
                </app-form-field>
                <app-form-field [error]="fieldErrors.of('smtp.seguridad')" [label]="ui.SECURITY" for="smtp-security">
                  <p-select inputId="smtp-security" formControlName="seguridad" [options]="security" optionLabel="label" optionValue="value" appendTo="body" />
                </app-form-field>
                <app-form-field [error]="fieldErrors.of('smtp.correoRemitente')" [label]="ui.FROM" for="smtp-from" [control]="form.controls.smtp.controls.correoRemitente">
                  <input pInputText id="smtp-from" type="email" formControlName="correoRemitente" maxlength="254" />
                </app-form-field>
                <app-form-field [error]="fieldErrors.of('smtp.usuario')" [label]="ui.USER" for="smtp-user">
                  <input pInputText id="smtp-user" formControlName="usuario" maxlength="254" autocomplete="off" />
                </app-form-field>
                <app-form-field [error]="fieldErrors.of('smtp.clave')" [label]="ui.PASSWORD" for="smtp-password" [hint]="hasPassword() ? ui.PASSWORD_KEPT : ui.PASSWORD_NEW">
                  <input pInputText id="smtp-password" type="password" formControlName="clave" maxlength="500" autocomplete="new-password" />
                </app-form-field>
              </div>
            }
            @if (canWrite()) {
              <div class="form-actions">
                <p-button type="button" [label]="common.SAVE" icon="pi pi-save" [loading]="saving()" [disabled]="conflict()" (onClick)="save()" />
                <button type="submit" class="sr-only">{{ common.SAVE }}</button>
              </div>
            }
          </app-form-section>
        </form>

        <app-form-section [heading]="ui.BRAND" [description]="ui.BRAND_HELP" [level]="2" [panel]="true">
          <p class="line">
            @if (brandAt(); as date) { {{ ui.BRAND_SYNCED }} {{ date | date: 'dd/MM/yyyy HH:mm' }} } @else { {{ ui.BRAND_NEVER }} }
          </p>
          @if (brandError()) { <p-message severity="error" role="alert" [text]="brandError()" /> }
          @if (brandDone()) { <p-message severity="success" role="status" [text]="ui.BRAND_DONE" /> }
          @if (canWrite()) {
            <div class="form-actions">
              <p-button [label]="ui.BRAND_SYNC" icon="pi pi-sync" severity="secondary" [outlined]="true" [loading]="syncing()" (onClick)="syncBrand()" />
            </div>
          }
        </app-form-section>

        @if (canWrite()) {
          <app-form-section [heading]="ui.TEST" [description]="ui.TEST_HELP" [level]="2" [panel]="true">
            <form class="test" [formGroup]="test" (ngSubmit)="sendTest()">
              <app-form-field [error]="fieldErrors.of('correo')" [label]="ui.TEST_EMAIL" for="test-email" [control]="test.controls.correo">
                <input pInputText id="test-email" type="email" formControlName="correo" maxlength="254" />
              </app-form-field>
              <p-button type="button" [label]="ui.TEST_SEND" icon="pi pi-send" [loading]="testing()" (onClick)="sendTest()" />
              <button type="submit" class="sr-only">{{ ui.TEST_SEND }}</button>
            </form>
            @if (testError()) { <p-message severity="error" role="alert" [text]="testError()" /> }
            @if (queuedFor()) {
              <div class="note" role="status">
                <p-message severity="success" [text]="ui.TEST_QUEUED(queuedFor())" />
                <a routerLink="/notificaciones/envios">{{ ui.SEE_SENDS }}</a>
              </div>
            }
          </app-form-section>
        }
      </div>
    }
  `,
  styleUrl: '../notificaciones.scss',
  styles: `
    .sender { display: flex; flex-direction: column; gap: 1rem; }
    .form-actions { display: flex; justify-content: flex-end; }
    .line { margin: 0; }
    .test { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.75rem; }
    .test app-form-field { flex: 1 1 16rem; }
  `,
})
export class RemitentePageComponent {
  private readonly api = inject(NotificacionService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly ui = UI;
  readonly common = COMMON;
  readonly languages = IDIOMA_OPTIONS;
  readonly security = [...SMTP_SEGURIDAD_OPTIONS];
  readonly canWrite = computed(() => this.session.can('notificaciones.remitente.gestionar'));

  readonly form = new FormGroup({
    nombre: text(Validators.required, notBlank),
    correoRespuesta: text(Validators.email),
    idioma: new FormControl('es', { nonNullable: true }),
    servidorPropio: new FormControl(false, { nonNullable: true }),
    smtp: new FormGroup({
      host: text(Validators.required, Validators.pattern(/^[A-Za-z0-9.:-]+$/)),
      puerto: new FormControl<number | null>(587, { validators: [Validators.required] }),
      seguridad: new FormControl<SeguridadSmtp>('STARTTLS', { nonNullable: true }),
      correoRemitente: text(Validators.required, Validators.email),
      usuario: text(),
      clave: text(),
    }),
  });
  readonly test = new FormGroup({ correo: text(Validators.required, Validators.email) });
  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form, this.test]);

  private readonly version = signal<number | null>(null);
  readonly ownServer = signal(false);
  readonly hasPassword = signal(false);
  readonly brandAt = signal<string | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly saving = signal(false);
  readonly saved = signal(false);
  readonly conflict = signal(false);
  readonly saveError = signal('');
  readonly syncing = signal(false);
  readonly brandDone = signal(false);
  readonly brandError = signal('');
  readonly testing = signal(false);
  readonly testError = signal('');
  readonly queuedFor = signal('');

  constructor() {
    this.form.controls.servidorPropio.valueChanges.pipe(takeUntilDestroyed()).subscribe(own => this.toggleServer(own));
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.api.remitente().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: sender => {
        this.fill(sender);
        this.loading.set(false);
      },
      error: error => {
        this.loadError.set(notificacionError(error, UI.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }

  save(): void {
    if (!this.canWrite() || this.saving() || this.conflict()) return;
    this.saved.set(false);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    this.saving.set(true);
    this.saveError.set('');
    this.api.guardarRemitente(this.version(), this.payload()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: sender => {
        this.fill(sender);
        this.saving.set(false);
        this.saved.set(true);
      },
      error: error => {
        if (this.fieldErrors.show(error)) focusFirstError(this.fieldInjector);
        this.saving.set(false);
        if (errorStatus(error) === 409) this.conflict.set(true);
        else this.saveError.set(notificacionError(error, UI.SAVE_ERROR));
      },
    });
  }

  syncBrand(): void {
    if (this.syncing() || !this.canWrite()) return;
    this.syncing.set(true);
    this.brandDone.set(false);
    this.brandError.set('');
    this.api.sincronizarMarca().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      // Only the date: the form may hold unsaved changes.
      next: sender => {
        this.brandAt.set(sender.marcaSincronizadaEn);
        this.syncing.set(false);
        this.brandDone.set(true);
      },
      error: error => {
        this.brandError.set(notificacionError(error, UI.BRAND_ERROR));
        this.syncing.set(false);
      },
    });
  }

  sendTest(): void {
    if (!this.canWrite() || this.testing()) return;
    this.queuedFor.set('');
    this.testError.set('');
    if (this.test.invalid) {
      this.test.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const correo = this.test.controls.correo.value.trim();
    this.testing.set(true);
    this.api.probarCorreo(correo).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.queuedFor.set(correo);
        this.testing.set(false);
      },
      error: error => {
        if (this.fieldErrors.show(error)) focusFirstError(this.fieldInjector);
        this.testError.set(notificacionError(error, UI.TEST_ERROR));
        this.testing.set(false);
      },
    });
  }

  private toggleServer(own: boolean): void {
    this.ownServer.set(own);
    if (own && this.canWrite()) this.form.controls.smtp.enable();
    else this.form.controls.smtp.disable();
  }

  private fill(sender: Remitente): void {
    const smtp = sender.smtp;
    this.conflict.set(false);
    this.saveError.set('');
    this.version.set(sender.version);
    this.hasPassword.set(smtp?.tieneClave ?? false);
    this.brandAt.set(sender.marcaSincronizadaEn);
    this.form.reset({
      nombre: sender.nombre,
      correoRespuesta: sender.correoRespuesta ?? '',
      idioma: sender.idioma,
      servidorPropio: !!smtp,
      smtp: {
        host: smtp?.host ?? '',
        puerto: smtp?.puerto ?? 587,
        seguridad: smtp?.seguridad ?? 'STARTTLS',
        correoRemitente: smtp?.correoRemitente ?? '',
        usuario: smtp?.usuario ?? '',
        clave: '',
      },
    });
    if (!this.canWrite()) this.form.disable({ emitEvent: false });
    this.toggleServer(!!smtp);
  }

  private payload(): RemitenteCambio {
    const { nombre, correoRespuesta, idioma, servidorPropio, smtp } = this.form.getRawValue();
    return {
      nombre: nombre.trim(),
      correoRespuesta: correoRespuesta.trim() || null,
      idioma,
      smtp: servidorPropio ? {
        host: smtp.host.trim(),
        puerto: smtp.puerto!,
        seguridad: smtp.seguridad,
        correoRemitente: smtp.correoRemitente.trim(),
        usuario: smtp.usuario.trim() || null,
        clave: smtp.clave || null,
      } : null,
    };
  }
}
