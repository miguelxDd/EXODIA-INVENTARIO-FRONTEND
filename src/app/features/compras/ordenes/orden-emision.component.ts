import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { Observable } from 'rxjs';
import { COMPRAS_UI, EMISION_UI } from '@core/constants';
import { ConfirmarOrdenRequest, EmisionOrden, OrdenCompra } from '@core/models';
import { EmisionOrdenService, SessionService } from '@core/services';
import { businessNow } from '@core/utils/business-date';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { downloadBlob } from '@shared/utils/download-blob';
import { IsoDatePipe } from './iso-date.pipe';
import { UiError, serverDetail, toIsoDate } from './orden-utils';

const MAX_RECIPIENTS = 5;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const splitEmails = (value: string): string[] => value.split(/[,;\s]+/).filter(Boolean);

@Component({
  selector: 'app-orden-emision',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, IsoDatePipe, ReactiveFormsModule, ButtonModule, CheckboxModule, DatePickerModule, DialogModule, InputTextModule,
    MessageModule, TagModule, TextareaModule, FechaInicialDirective, FormFieldComponent, UsuarioNombreComponent],
  template: `
    <section class="surface-panel" aria-labelledby="oc-emision">
      <header>
        <h2 id="oc-emision">{{ ui.TITLE }}</h2>
        @if (data(); as d) {
          <p-tag [value]="ui.STATES[d.estado]" [severity]="ui.SEVERITY[d.estado]" />
          @if (d.reenvioPendiente) { <p-tag severity="warn" [value]="ui.RESEND_PENDING" /> }
        }
      </header>
      @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
      @if (notice()) { <p-message severity="success" [text]="notice()!" role="status" /> }
      <div class="buttons">
        @if (canSend()) { <p-button [label]="ui.SEND" icon="pi pi-send" (onClick)="openSend()" /> }
        @if (canConfirm()) {
          <p-button [label]="ui.CONFIRM" icon="pi pi-check-circle" severity="secondary" (onClick)="openConfirm()" />
        }
        <p-button [label]="ui.PDF" icon="pi pi-file-pdf" severity="secondary" [text]="true" (onClick)="download()" />
      </div>

      @if (data(); as d) {
        <h3>{{ ui.SENDINGS }}</h3>
        @for (envio of d.envios; track envio.id) {
          <article>
            <p><strong>{{ envio.enviadoEn | date: 'dd/MM/yyyy HH:mm' }}</strong> · <app-usuario-nombre [id]="envio.enviadoPor" />
              <p-button [label]="ui.SENT_PDF" icon="pi pi-download" severity="secondary" [text]="true" size="small"
                (onClick)="download(envio.id)" />
            </p>
            <ul>
              @for (to of envio.destinatarios; track to.correo) {
                <li>{{ to.correo }} <p-tag [value]="ui.DELIVERY[to.estado]" [severity]="ui.DELIVERY_SEVERITY[to.estado]" />
                  @if (to.detalle) { <small class="muted">{{ to.detalle }}</small> }
                </li>
              }
            </ul>
            @if (envio.mensaje) { <p class="muted">{{ envio.mensaje }}</p> }
          </article>
        } @empty {
          <p class="muted">{{ ui.NO_SENDINGS }}</p>
        }
        @if (d.confirmaciones.length) {
          <h3>{{ ui.CONFIRMATIONS }}</h3>
          @for (c of d.confirmaciones; track c.id) {
            <article>
              <p>{{ c.fechaConfirmacion | isoDate }} · {{ c.conCambios ? ui.WITH_CHANGES : ui.AS_SENT }}
                @if (c.fechaPrometida) { · {{ ui.PROMISED }} {{ c.fechaPrometida | isoDate }} }
                · <app-usuario-nombre [id]="c.registradoPor" /></p>
              @if (c.observaciones) { <p class="muted">{{ c.observaciones }}</p> }
            </article>
          }
        }
      }
    </section>

    <p-dialog [header]="ui.SEND" [visible]="dialog() === 'send'" (visibleChange)="close()" [modal]="true" [draggable]="false"
      styleClass="dialog-md">
      <form [formGroup]="sendForm" (ngSubmit)="send()" novalidate>
        @if (dialogError()) { <p-message severity="error" [text]="dialogError()!" role="alert" /> }
        <app-form-field [label]="ui.RECIPIENTS" for="em-para" [hint]="ui.RECIPIENTS_HINT" [control]="sendForm.controls.destinatarios"
          [error]="sendErrors.of('destinatarios')" [messages]="{ emails: ui.RECIPIENTS_INVALID }">
          <input pInputText id="em-para" formControlName="destinatarios" autocomplete="off" />
        </app-form-field>
        <app-form-field [label]="ui.MESSAGE" for="em-mensaje" [error]="sendErrors.of('mensaje')">
          <textarea pTextarea id="em-mensaje" formControlName="mensaje" rows="3" maxlength="1000"></textarea>
        </app-form-field>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="close()" />
        <p-button type="button" [label]="ui.SEND" icon="pi pi-send" [loading]="saving()" (onClick)="send()" />
      </ng-template>
    </p-dialog>

    <p-dialog [header]="ui.CONFIRM" [visible]="dialog() === 'confirm'" (visibleChange)="close()" [modal]="true" [draggable]="false"
      styleClass="dialog-md">
      <form [formGroup]="confirmForm" (ngSubmit)="confirm()" novalidate>
        @if (dialogError()) { <p-message severity="error" [text]="dialogError()!" role="alert" /> }
        <app-form-field [label]="ui.CONFIRMED_ON" for="em-fecha" [control]="confirmForm.controls.fechaConfirmacion"
          [error]="confirmErrors.of('fechaConfirmacion')" [messages]="{ required: ui.REQUIRED }">
          <p-datepicker appFechaInicial inputId="em-fecha" formControlName="fechaConfirmacion" dateFormat="dd/mm/yy" appendTo="body" />
        </app-form-field>
        <app-form-field [label]="ui.PROMISED" for="em-prometida" [error]="confirmErrors.of('fechaPrometida')">
          <p-datepicker inputId="em-prometida" formControlName="fechaPrometida" dateFormat="dd/mm/yy" [showClear]="true" appendTo="body" />
        </app-form-field>
        <div class="form-check">
          <p-checkbox inputId="em-cambios" formControlName="conCambios" [binary]="true" />
          <label for="em-cambios">{{ ui.HAS_CHANGES }}</label>
        </div>
        <app-form-field [label]="ui.NOTES" for="em-obs" [error]="confirmErrors.of('observaciones')">
          <textarea pTextarea id="em-obs" formControlName="observaciones" rows="3" maxlength="1000"></textarea>
        </app-form-field>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="close()" />
        <p-button type="button" [label]="ui.CONFIRM" icon="pi pi-check" [loading]="saving()" (onClick)="confirm()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    header, .buttons { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    h2 { font-size: 1.15rem; margin: 0; }
    h3 { font-size: 1rem; }
    .buttons { margin-top: 0.75rem; }
    .muted { color: var(--p-text-muted-color); }
    article { border-bottom: 1px solid var(--p-content-border-color); }
    ul { list-style: none; padding: 0; }
    li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; overflow-wrap: anywhere; }
  `,
})
export class OrdenEmisionComponent {
  private readonly api = inject(EmisionOrdenService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly sendSubmission = new IdempotentSubmission();
  private readonly confirmSubmission = new IdempotentSubmission();

  readonly ui = EMISION_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly order = input.required<OrdenCompra>();
  readonly data = signal<EmisionOrden | null>(null);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly dialog = signal<'send' | 'confirm' | null>(null);
  readonly dialogError = signal<string | null>(null);
  readonly saving = signal(false);

  readonly sendForm = new FormGroup({
    destinatarios: new FormControl('', {
      nonNullable: true,
      validators: control => {
        const emails = splitEmails(control.value);
        return emails.length > MAX_RECIPIENTS || emails.some(e => !EMAIL.test(e)) ? { emails: true } : null;
      },
    }),
    mensaje: new FormControl('', { nonNullable: true }),
  });
  readonly confirmForm = new FormGroup({
    fechaConfirmacion: new FormControl<Date | null>(null, Validators.required),
    fechaPrometida: new FormControl<Date | null>(null),
    conCambios: new FormControl(false, { nonNullable: true }),
    observaciones: new FormControl('', { nonNullable: true }),
  });
  readonly sendErrors = serverFieldErrors([this.sendForm]);
  readonly confirmErrors = serverFieldErrors([this.confirmForm]);

  readonly canSend = computed(() => ['APROBADA', 'PARCIAL'].includes(this.order().estado) && !!this.data()
    && this.session.can('compras.orden.enviar'));
  readonly canConfirm = computed(() => ['APROBADA', 'PARCIAL'].includes(this.order().estado)
    && !!this.data()?.envios.length && !this.data()!.reenvioPendiente && this.session.can('compras.orden.confirmar_proveedor'));

  constructor() {
    effect(() => {
      this.order();
      untracked(() => this.load());
    });
  }

  load(): void {
    this.api.consultar(this.order().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => this.data.set(data),
      error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.LOAD_ERROR),
    });
  }

  openSend(): void {
    this.sendForm.reset({ destinatarios: this.data()?.correoSugerido ?? '', mensaje: '' });
    this.open('send');
  }

  openConfirm(): void {
    this.confirmForm.reset({ fechaConfirmacion: businessNow(), fechaPrometida: null, conCambios: false, observaciones: '' });
    this.open('confirm');
  }

  close(): void {
    this.dialog.set(null);
  }

  send(): void {
    const destinatarios = splitEmails(this.sendForm.controls.destinatarios.value);
    const mensaje = this.sendForm.controls.mensaje.value.trim();
    const body = { ...(destinatarios.length ? { destinatarios } : {}), ...(mensaje ? { mensaje } : {}) };
    // A resend with the same text is a new sending.
    this.submit(this.sendForm, this.sendErrors, () => this.api.enviar(this.order().id, body,
      this.sendSubmission.keyFor({ ...body, envios: this.data()?.envios.length })), this.ui.SENT);
  }

  confirm(): void {
    const v = this.confirmForm.getRawValue();
    this.submit(this.confirmForm, this.confirmErrors, () => {
      const body: ConfirmarOrdenRequest = {
        fechaConfirmacion: toIsoDate(v.fechaConfirmacion!),
        conCambios: v.conCambios,
        ...(v.fechaPrometida ? { fechaPrometida: toIsoDate(v.fechaPrometida) } : {}),
        ...(v.observaciones.trim() ? { observaciones: v.observaciones.trim() } : {}),
      };
      return this.api.confirmar(this.order().id, body,
        this.confirmSubmission.keyFor({ ...body, confirmaciones: this.data()?.confirmaciones.length }));
    }, this.ui.CONFIRMED);
  }

  download(envioId?: number): void {
    this.error.set(null);
    this.api.pdf(this.order().id, envioId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => downloadBlob(blob, `${this.order().numero}.pdf`),
      error: () => this.error.set(this.ui.PDF_ERROR),
    });
  }

  private open(dialog: 'send' | 'confirm'): void {
    this.dialogError.set(null);
    this.notice.set(null);
    this.sendErrors.clear();
    this.confirmErrors.clear();
    this.dialog.set(dialog);
  }

  private submit(form: FormGroup, errors: ReturnType<typeof serverFieldErrors>, command: () => Observable<unknown>,
    done: string): void {
    if (this.saving()) return;
    this.dialogError.set(null);
    errors.clear();
    form.markAllAsTouched();
    if (form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    this.saving.set(true);
    command().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.dialog.set(null);
        this.notice.set(done);
        this.load();
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (!errors.show(err)) this.dialogError.set(serverDetail(err) || this.ui.SAVE_ERROR);
      },
    });
  }
}
