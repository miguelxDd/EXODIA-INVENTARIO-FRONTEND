import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, OnInit, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { Observable, Subscription } from 'rxjs';
import { CANAL_LABELS, IDIOMA_OPTIONS, NOTIFICACIONES_UI } from '@core/constants';
import type { CanalAviso, Plantilla, PlantillaNueva, TipoEvento, VistaPreviaPlantilla } from '@core/models';
import { NotificacionService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { errorStatus, notificacionError } from '../notificaciones-errors';
import { serverFieldErrors } from '@core/utils/server-field-errors';

const UI = NOTIFICACIONES_UI.TEMPLATES;
const COMMON = NOTIFICACIONES_UI.COMMON;

@Component({
  selector: 'app-plantilla-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [
    ReactiveFormsModule, ButtonModule, ConfirmDialogModule, DialogModule, InputTextModule, MessageModule, SelectModule,
    TagModule, TextareaModule, FormFieldComponent,
  ],
  template: `
    <p-dialog [header]="heading()" [visible]="true" (visibleChange)="closed.emit()" [modal]="true" [draggable]="false" styleClass="dialog-lg">
      <form class="form" [formGroup]="form" (ngSubmit)="save()">
        @if (conflict()) {
          <div class="note" role="alert">
            <p-message severity="warn" [text]="common.CONFLICT" />
            <p-button type="button" [label]="common.LOAD_CURRENT" icon="pi pi-refresh" severity="secondary" (onClick)="loadCurrent()" />
          </div>
        } @else if (error()) {
          <p-message severity="error" role="alert" [text]="error()" />
        }
        @if (tipo().sensible) {
          <p-message severity="info" [text]="ui.SENSITIVE + ' ' + ui.SECRET_BODY(secretTokens())" />
        } @else if (tipo().privado) {
          <p-message severity="info" [text]="ui.PRIVATE" />
        }
        <div class="form-grid">
          <app-form-field [error]="fieldErrors.of('idioma')" [label]="ui.LANGUAGE" for="template-language">
            <p-select inputId="template-language" formControlName="idioma" [options]="languages" optionLabel="label" optionValue="value" appendTo="body" />
          </app-form-field>
        </div>
        <app-form-field [error]="fieldErrors.of('asunto')" [label]="ui.SUBJECT" for="template-subject" [control]="form.controls.asunto">
          <input pInputText id="template-subject" formControlName="asunto" maxlength="200" (focus)="lastField = 'asunto'" />
        </app-form-field>
        <app-form-field [error]="fieldErrors.of('cuerpo')" [label]="ui.BODY" for="template-body" [control]="form.controls.cuerpo">
          <textarea pTextarea id="template-body" rows="8" formControlName="cuerpo" maxlength="4000" (focus)="lastField = 'cuerpo'"></textarea>
        </app-form-field>

        <div>
          <strong>{{ ui.VARIABLES }}</strong>
          @if (canWrite()) { <p class="muted">{{ ui.VARIABLES_HINT }}</p> }
          <ul class="variables">
            @for (variable of variables(); track variable.nombre) {
              <li>
                <button type="button" [disabled]="!canWrite()" (click)="insert(variable.nombre, variable.secreta)"
                  [attr.aria-label]="ui.VARIABLE_ARIA(variable.nombre, variable.descripcion) + (variable.secreta ? ' (' + ui.SECRET + ')' : '')">
                  <code>{{ token(variable.nombre) }}</code><span>{{ variable.descripcion }}</span>
                  @if (variable.secreta) { <p-tag [value]="ui.SECRET" severity="warn" /> }
                </button>
              </li>
            }
          </ul>
        </div>

        <div class="preview">
          <div class="preview-head">
            <p-button type="button" [label]="ui.PREVIEW" icon="pi pi-eye" severity="secondary" [outlined]="true"
              [loading]="previewing()" (onClick)="showPreview()" />
            <span class="muted">{{ ui.PREVIEW_HINT }}</span>
          </div>
          @if (previewError()) { <p-message severity="error" role="alert" [text]="previewError()" /> }
          @if (preview(); as result) {
            @if (stale()) { <p-message severity="warn" [text]="ui.PREVIEW_STALE" /> }
            <p class="preview-subject"><strong>{{ result.asunto }}</strong></p>
            @if (canal() === 'correo') {
              <iframe #frame sandbox="" [title]="ui.PREVIEW_FRAME"></iframe>
            } @else {
              <p class="preview-text">{{ result.texto }}</p>
            }
          }
        </div>
        <button type="submit" class="sr-only">{{ common.SAVE }}</button>
      </form>
      <ng-template #footer>
        @if (canWrite() && current()) {
          <p-button type="button" class="remove" [label]="ui.DELETE" icon="pi pi-undo" severity="danger" [text]="true"
            [disabled]="saving()" (onClick)="confirmDelete()" />
        }
        <p-button type="button" [label]="common.CLOSE" severity="secondary" [text]="true" (onClick)="closed.emit()" />
        @if (canWrite()) {
          <p-button type="button" [label]="current() ? common.SAVE : ui.CREATE" icon="pi pi-save" [loading]="saving()"
            [disabled]="conflict()" (onClick)="save()" />
        }
      </ng-template>
    </p-dialog>
    <p-confirmDialog />
  `,
  styles: `
    .note { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .muted { margin: 0.25rem 0; color: var(--p-text-muted-color); font-size: 0.8125rem; }
    .variables { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 0.25rem 0 0; padding: 0; list-style: none; }
    .variables button { display: flex; flex-direction: column; align-items: flex-start; gap: 0.125rem; padding: 0.375rem 0.625rem;
      border: 1px solid var(--p-content-border-color); border-radius: var(--radius-sm); background: transparent;
      color: var(--p-text-color); text-align: left; cursor: pointer; }
    .variables button:disabled { cursor: default; }
    .variables span { font-size: 0.75rem; color: var(--p-text-muted-color); }
    .preview { display: flex; flex-direction: column; gap: 0.5rem; min-width: 0; }
    .preview-head { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .preview-subject, .preview-text { margin: 0; overflow-wrap: anywhere; white-space: pre-line; }
    iframe { width: 100%; height: 24rem; border: 1px solid var(--p-content-border-color); border-radius: var(--radius-sm); background: #fff; }
  `,
})
export class PlantillaDialogComponent implements OnInit {
  private readonly api = inject(NotificacionService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly frame = viewChild<ElementRef<HTMLIFrameElement>>('frame');

  readonly tipo = input.required<TipoEvento>();
  readonly canal = input.required<CanalAviso>();
  readonly plantillas = input.required<Plantilla[]>();
  readonly canWrite = input(false);
  readonly saved = output<string>();
  readonly closed = output<void>();

  readonly ui = UI;
  readonly common = COMMON;
  readonly languages = IDIOMA_OPTIONS;
  readonly form = new FormGroup({
    idioma: new FormControl('es', { nonNullable: true }),
    asunto: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank, Validators.maxLength(200)] }),
    cuerpo: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank, Validators.maxLength(4000)] }),
  });
  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);
  lastField: 'asunto' | 'cuerpo' = 'cuerpo';

  readonly current = signal<Plantilla | null>(null);
  readonly saving = signal(false);
  readonly conflict = signal(false);
  readonly error = signal('');
  readonly previewing = signal(false);
  readonly preview = signal<VistaPreviaPlantilla | null>(null);
  readonly previewError = signal('');
  readonly stale = signal(false);
  private previewRequest?: Subscription;

  readonly heading = computed(() => UI.DIALOG_TITLE(this.tipo().nombre, CANAL_LABELS[this.canal()]));
  readonly variables = computed(() => [
    { nombre: 'empresa', descripcion: UI.COMPANY_VARIABLE, secreta: false },
    ...this.tipo().variables,
  ]);
  readonly secretTokens = computed(() =>
    this.tipo().variables.filter(variable => variable.secreta).map(variable => this.token(variable.nombre)).join(', '));

  constructor() {
    effect(() => {
      const frame = this.frame()?.nativeElement;
      // The server escapes every value and the empty sandbox blocks scripts.
      if (frame) frame.srcdoc = this.preview()?.html ?? '';
    });
  }

  ngOnInit(): void {
    this.fill(this.find('es'));
    if (!this.canWrite()) {
      this.form.controls.asunto.disable();
      this.form.controls.cuerpo.disable();
    }
    this.form.controls.idioma.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(language => this.fill(this.find(language)));
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.stale.set(true));
  }

  token(name: string): string {
    return `{{${name}}}`;
  }

  insert(name: string, secret = false): void {
    if (!this.canWrite()) return;
    // The server rejects a secret in the subject, which stays in the send log.
    if (secret) this.lastField = 'cuerpo';
    const control = this.form.controls[this.lastField];
    const element = document.getElementById(this.lastField === 'asunto' ? 'template-subject' : 'template-body') as
      HTMLInputElement | HTMLTextAreaElement | null;
    const value = control.value;
    const start = element?.selectionStart ?? value.length;
    const end = element?.selectionEnd ?? value.length;
    const token = this.token(name);
    control.setValue(value.slice(0, start) + token + value.slice(end));
    element?.focus();
    element?.setSelectionRange(start + token.length, start + token.length);
  }

  showPreview(): void {
    if (!this.valid()) return;
    this.previewRequest?.unsubscribe();
    this.previewing.set(true);
    this.previewError.set('');
    this.previewRequest = this.api.vistaPrevia(this.payload()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.preview.set(result);
        this.stale.set(false);
        this.previewing.set(false);
      },
      error: error => {
        this.previewError.set(notificacionError(error, UI.PREVIEW_ERROR));
        this.previewing.set(false);
      },
    });
  }

  save(): void {
    if (!this.canWrite() || this.saving() || this.conflict() || !this.valid()) return;
    const current = this.current();
    const { asunto, cuerpo } = this.form.getRawValue();
    this.run(current
      ? this.api.actualizarPlantilla(current.id, current.version, { asunto, cuerpo })
      : this.api.crearPlantilla(this.payload()), UI.SAVED);
  }

  confirmDelete(): void {
    this.confirmation.confirm({
      header: UI.DELETE_TITLE,
      message: UI.DELETE_CONFIRM,
      acceptLabel: UI.DELETE,
      rejectLabel: COMMON.CANCEL,
      accept: () => this.remove(),
    });
  }

  remove(): void {
    const current = this.current();
    if (current) this.run(this.api.eliminarPlantilla(current.id, current.version), UI.DELETED);
  }

  /** Replaces the edited text with what is stored now; only on request. */
  loadCurrent(): void {
    this.error.set('');
    this.api.plantillas(0, 100).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        this.conflict.set(false);
        const language = this.form.controls.idioma.value;
        this.fill(page.contenido.find(t => this.matches(t, language)) ?? null);
      },
      error: error => {
        this.conflict.set(false);
        this.error.set(notificacionError(error, UI.LOAD_ERROR));
      },
    });
  }

  private run(request: Observable<unknown>, message: string): void {
    this.saving.set(true);
    this.error.set('');
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.saved.emit(message);
      },
      error: error => {
        if (this.fieldErrors.show(error)) focusFirstError(this.fieldInjector);
        this.saving.set(false);
        if (errorStatus(error) === 409) this.conflict.set(true);
        else this.error.set(notificacionError(error, UI.SAVE_ERROR));
      },
    });
  }

  private valid(): boolean {
    const { asunto, cuerpo } = this.form.controls;
    if (asunto.invalid || cuerpo.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return false;
    }
    return true;
  }

  private payload(): PlantillaNueva {
    return { tipoEvento: this.tipo().codigo, canal: this.canal(), ...this.form.getRawValue() };
  }

  private matches(template: Plantilla, language: string): boolean {
    return template.tipoEvento === this.tipo().codigo && template.canal === this.canal() && template.idioma === language;
  }

  private find(language: string): Plantilla | null {
    return this.plantillas().find(t => this.matches(t, language)) ?? null;
  }

  private fill(template: Plantilla | null): void {
    this.current.set(template);
    this.conflict.set(false);
    this.error.set('');
    this.preview.set(null);
    const text = template ?? this.tipo().textosBase[this.canal()] ?? { asunto: '', cuerpo: '' };
    this.form.patchValue({ asunto: text.asunto, cuerpo: text.cuerpo });
  }
}
