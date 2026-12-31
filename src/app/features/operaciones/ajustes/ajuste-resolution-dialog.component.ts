import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { INVENTARIO_UI } from '@core/constants';
import { AjusteResponse } from '@core/models';
import { AjusteService } from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { serverFieldErrors } from '@core/utils/server-field-errors';

const UI = INVENTARIO_UI.AJUSTES.APPROVAL;

export interface AjusteResolution {
  ajuste: AjusteResponse;
  action: 'approve' | 'reject';
}

/** `ajuste` is null when the document changed and the list must be read again. */
export interface ResolutionOutcome {
  ajuste: AjusteResponse | null;
  text: string;
}

type Failure = { codigoError?: string | null; userMessage?: string };

@Component({
  selector: 'app-ajuste-resolution-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, MessageModule, TextareaModule, FormFieldComponent],
  template: `
    <p-dialog [header]="title()" [visible]="!!request()" (visibleChange)="close()" [modal]="true" [closable]="!saving()"
      [draggable]="false" styleClass="dialog-sm">
      <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        @if (error()) { <p-message class="form-alert" severity="error" [text]="error()!" /> }
        <p>{{ rejecting() ? ui.REJECT_CONFIRM : ui.APPROVE_CONFIRM }}</p>
        @if (rejecting()) {
          <app-form-field [error]="fieldErrors.of('motivo')" [label]="ui.REJECT_REASON" for="rejection-reason" [control]="form.controls.motivo" [hint]="ui.REASON_HINT">
            <textarea pTextarea id="rejection-reason" formControlName="motivo" rows="3" maxlength="500"></textarea>
          </app-form-field>
          <button type="submit" class="sr-only" tabindex="-1" aria-hidden="true"></button>
        }
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="close()" />
        <p-button type="button" [label]="rejecting() ? ui.REJECT : ui.APPROVE" [severity]="rejecting() ? 'danger' : 'primary'"
          [icon]="rejecting() ? 'pi pi-times' : 'pi pi-check'" [loading]="saving()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
})
export class AjusteResolutionDialogComponent {
  private readonly ajustes = inject(AjusteService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly request = model<AjusteResolution | null>(null);
  readonly finished = output<ResolutionOutcome>();

  readonly ui = UI;
  readonly common = INVENTARIO_UI.COMMON;
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly rejecting = computed(() => this.request()?.action === 'reject');
  readonly title = computed(() => {
    const request = this.request();
    if (!request) return '';
    const number = request.ajuste.numeroAjuste;
    return request.action === 'reject' ? UI.REJECT_TITLE(number) : UI.APPROVE_TITLE(number);
  });
  readonly form = new FormGroup({
    motivo: new FormControl('', { nonNullable: true }),
  });
  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    effect(() => {
      const request = this.request();
      untracked(() => {
        const motivo = this.form.controls.motivo;
        motivo.setValidators(request?.action === 'reject' ? [Validators.required, notBlank, Validators.maxLength(500)] : []);
        this.form.reset();
        this.error.set(null);
      });
    });
  }

  close(): void {
    if (!this.saving()) this.request.set(null);
  }

  submit(): void {
    const request = this.request();
    if (!request || this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const { id, version, numeroAjuste } = request.ajuste;
    const reject = request.action === 'reject';
    this.saving.set(true);
    this.error.set(null);
    const call = reject
      ? this.ajustes.rechazar(id, version!, this.form.controls.motivo.value.trim())
      : this.ajustes.aprobar(id, version!);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ajuste => this.finish({ ajuste, text: reject ? UI.REJECTED(numeroAjuste) : UI.APPROVED(numeroAjuste) }),
      error: (err: unknown) => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        const conflict = conflictText(err);
        if (conflict) {
          this.finish({ ajuste: null, text: conflict });
          return;
        }
        this.saving.set(false);
        this.error.set(inventarioErrorMessage(err, reject ? UI.REJECT_ERROR : UI.APPROVE_ERROR));
      },
    });
  }

  private finish(outcome: ResolutionOutcome): void {
    this.saving.set(false);
    this.request.set(null);
    this.finished.emit(outcome);
  }
}

function conflictText(error: unknown): string | null {
  const { codigoError, userMessage } = (error ?? {}) as Failure;
  switch (codigoError) {
    case 'INV-048': return UI.OWN_ERROR;
    case 'INV-053': return UI.RESOLVED_ERROR;
    case 'INV-008': return UI.STALE_ERROR;
    case 'INV-054': return UI.NOT_APPLICABLE(sentence(userMessage ?? UI.NOT_APPLICABLE_FALLBACK));
    default: return null;
  }
}

const sentence = (text: string) => /[.!?]$/.test(text) ? text : `${text}.`;
