import { ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { AUTHOR_UI, LOCATIONS_UI } from '@core/constants';
import { EtiquetaReemplazo, LabelOwner, ReplaceReason } from '@core/models';
import { EtiquetaService } from '@core/services';
import { CommandKey } from '@core/utils/command-key';
import { codedErrorMessage } from '@core/utils/inventario-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { DayTimePipe } from '@shared/pipes/day-time.pipe';
import { serverFieldErrors } from '@core/utils/server-field-errors';

const UI = LOCATIONS_UI.REPLACE;

/** Create it when needed and destroy it on `closed`. */
@Component({
  selector: 'app-replace-label-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DayTimePipe,
    UsuarioNombreComponent,
    ReactiveFormsModule, ButtonModule, DialogModule, InputTextModule, MessageModule, ProgressSpinnerModule, SelectModule,
    TextareaModule, FormFieldComponent,
  ],
  template: `
    <p-dialog [header]="ui.TITLE(code())" [visible]="true" (visibleChange)="closed.emit()" [modal]="true" [draggable]="false"
      styleClass="dialog-md">
      @if (done(); as result) {
        <p-message severity="success" role="status" [text]="ui.DONE(result.codigoNuevo)" />
      } @else {
        <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <p class="help">{{ ui.HELP }}</p>
          @if (error()) { <p-message class="form-alert" severity="error" [text]="error()!" /> }
          <app-form-field [error]="fieldErrors.of('motivo')" [label]="ui.REASON" for="replace-reason" [control]="form.controls.motivo">
            <p-select inputId="replace-reason" formControlName="motivo" [options]="reasons" optionLabel="label" optionValue="value"
              [placeholder]="ui.REASON_PLACEHOLDER" appendTo="body" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('codigoNuevo')" [label]="ui.NEW_CODE" for="replace-code" [control]="form.controls.codigoNuevo" [hint]="ui.NEW_CODE_HINT"
            [messages]="{ pattern: ui.ASCII }">
            <input id="replace-code" pInputText formControlName="codigoNuevo" maxlength="100" autocomplete="off" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('comentarios')" [label]="ui.COMMENTS" for="replace-comments">
            <textarea pTextarea id="replace-comments" rows="2" formControlName="comentarios" maxlength="500"></textarea>
          </app-form-field>
          <button type="submit" class="sr-only" tabindex="-1" aria-hidden="true">{{ ui.CONFIRM }}</button>
        </form>
      }

      <section class="history" [attr.aria-label]="ui.HISTORY">
        <h3>{{ ui.HISTORY }}</h3>
        @if (historyError()) {
          <p-message severity="warn" [text]="ui.HISTORY_ERROR" />
        } @else if (!history()) {
          <p-progressSpinner strokeWidth="4" [style]="{ width: '2rem', height: '2rem' }" [attr.aria-label]="ui.LOADING" />
        } @else {
          <ul>
            @for (item of history(); track item.fecha) {
              <li>
                <span class="codes"><code>{{ item.codigoAnterior }}</code> → <code>{{ item.codigoNuevo }}</code></span>
                <span class="muted">{{ reasonLabels[item.motivo] }} · {{ item.fecha | appDayTime }}</span>
                <span class="muted">{{ authorUi.REGISTERED_BY }}: <app-usuario-nombre [id]="item.usuarioId" [detail]="true" /></span>
                @if (item.comentarios) { <span class="muted">{{ item.comentarios }}</span> }
              </li>
            } @empty {
              <li class="muted">{{ ui.HISTORY_EMPTY }}</li>
            }
          </ul>
        }
      </section>

      <ng-template #footer>
        <p-button type="button" [label]="ui.CLOSE" severity="secondary" [text]="true" (onClick)="closed.emit()" />
        @if (done(); as result) {
          <p-button type="button" [label]="ui.PRINT" icon="pi pi-print" (onClick)="print.emit()" />
        } @else {
          <p-button type="button" [label]="ui.CONFIRM" icon="pi pi-check" [loading]="saving()" (onClick)="submit()" />
        }
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .help { margin: 0; color: var(--p-text-muted-color); }
    .history { margin-top: 1.25rem; padding-top: 1rem; border-top: 1px solid var(--p-content-border-color); }
    h3 { margin: 0 0 0.5rem; font-size: 0.95rem; }
    ul { display: flex; flex-direction: column; gap: 0.6rem; margin: 0; padding: 0; list-style: none; }
    li { display: flex; flex-direction: column; gap: 0.15rem; }
    .codes { overflow-wrap: anywhere; }
    .muted { color: var(--p-text-muted-color); font-size: 0.85rem; }
  `,
})
export class ReplaceLabelDialogComponent implements OnInit {
  readonly authorUi = AUTHOR_UI;
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly labels = inject(EtiquetaService);
  private readonly key = new CommandKey();

  readonly owner = input.required<LabelOwner>();
  readonly ownerId = input.required<number>();
  readonly code = input.required<string>();
  readonly replaced = output<EtiquetaReemplazo>();
  readonly print = output<void>();
  readonly closed = output<void>();

  readonly ui = UI;
  readonly reasonLabels = UI.REASONS;
  readonly reasons = Object.entries(UI.REASONS).map(([value, label]) => ({ value: value as ReplaceReason, label }));
  readonly form = new FormGroup({
    motivo: new FormControl<ReplaceReason | null>(null, [Validators.required]),
    codigoNuevo: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(100), Validators.pattern(/^[\x20-\x7E]*$/)] }),
    comentarios: new FormControl('', { nonNullable: true }),
  });
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly done = signal<EtiquetaReemplazo | null>(null);
  readonly history = signal<EtiquetaReemplazo[] | null>(null);
  readonly historyError = signal(false);

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  ngOnInit(): void {
    this.loadHistory();
  }

  submit(): void {
    if (this.saving() || this.done()) return;
    this.error.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const { motivo, codigoNuevo, comentarios } = this.form.getRawValue();
    const request = {
      motivo: motivo!,
      ...(codigoNuevo.trim() && { codigoNuevo: codigoNuevo.trim() }),
      ...(comentarios.trim() && { comentarios: comentarios.trim() }),
    };
    this.saving.set(true);
    this.labels.replace(this.owner(), this.ownerId(), request, this.key.for(request)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.saving.set(false);
        this.done.set(result);
        this.replaced.emit(result);
        this.loadHistory();
      },
      error: (err: unknown) => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.saving.set(false);
        this.error.set(codedErrorMessage(err, UI.ERROR));
      },
    });
  }

  private loadHistory(): void {
    this.historyError.set(false);
    this.labels.history(this.owner(), this.ownerId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: history => this.history.set(history),
      error: () => this.historyError.set(true),
    });
  }
}
