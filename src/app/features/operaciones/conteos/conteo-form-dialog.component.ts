import { ChangeDetectionStrategy, Component, DestroyRef, Injector, effect, inject, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { INVENTARIO_UI } from '@core/constants';
import { ConteoFisicoResponse } from '@core/models';
import { ConteoFisicoService, WarehouseCacheService } from '@core/services';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';

const UI = INVENTARIO_UI.CONTEOS;
const FORM = INVENTARIO_UI.FORM;

@Component({
  selector: 'app-conteo-form-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormFieldComponent, ReactiveFormsModule, ButtonModule, DialogModule, MessageModule, SelectModule, TextareaModule],
  template: `
    <p-dialog [header]="ui.NEW_TITLE" [(visible)]="visible" [modal]="true" [closable]="!saving()" [draggable]="false"
      styleClass="dialog-sm">
      @if (warehouses.bodegasFailed()) {
        <p-message severity="error" [text]="form_.LOAD_OPTIONS_ERROR" />
        <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" size="small" (onClick)="warehouses.loadBodegas(true)" />
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()" id="conteo-form" class="form" novalidate>
          @if (submitError()) { <p-message class="form-alert" severity="error" [text]="submitError()!" /> }
          <div class="form-grid form-grid--1">
            <app-form-field [label]="form_.BODEGA" for="ct-bodega" [control]="form.controls.bodegaId">
              <p-select inputId="ct-bodega" formControlName="bodegaId" [options]="warehouses.bodegaOptions()" [filter]="true" filterBy="label" optionLabel="label" optionValue="id"
                [placeholder]="form_.BODEGA_PLACEHOLDER" [loading]="warehouses.bodegasLoading()" [emptyMessage]="form_.NO_BODEGAS" appendTo="body" />
            </app-form-field>
            <app-form-field [label]="form_.COMMENTS" for="ct-comentarios" [control]="form.controls.comentarios">
              <textarea pTextarea id="ct-comentarios" formControlName="comentarios" rows="3" maxlength="2000"></textarea>
            </app-form-field>
          </div>
        </form>
      }
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="visible.set(false)" />
        <p-button type="button" (onClick)="submit()" [label]="common.SAVE" icon="pi pi-check" [loading]="saving()" [disabled]="warehouses.bodegasFailed()" />
      </ng-template>
    </p-dialog>
  `,
})
export class ConteoFormDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly conteos = inject(ConteoFisicoService);
  private readonly submission = new IdempotentSubmission();
  readonly warehouses = inject(WarehouseCacheService);

  readonly visible = model(false);
  readonly created = output<ConteoFisicoResponse>();

  readonly ui = UI;
  readonly form_ = FORM;
  readonly common = INVENTARIO_UI.COMMON;
  readonly saving = signal(false);
  readonly submitError = signal<string | null>(null);

  readonly form = this.fb.group({
    bodegaId: new FormControl<number | null>(null, Validators.required),
    comentarios: this.fb.control('', Validators.maxLength(2000)),
  });

  constructor() {
    effect(() => {
      if (!this.visible()) return;
      untracked(() => {
        this.submission.reset();
        this.form.reset();
        this.submitError.set(null);
        this.warehouses.loadBodegas();
      });
    });
  }

  submit(): void {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.submitError.set(null);
    const body = { bodegaId: v.bodegaId!, comentarios: v.comentarios.trim() || undefined };
    this.conteos.crear(body, this.submission.keyFor(body))
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: conteo => {
          this.saving.set(false);
          this.visible.set(false);
          this.created.emit(conteo);
        },
        error: err => {
          this.saving.set(false);
          this.submitError.set(inventarioErrorMessage(err, UI.CREATE_ERROR));
        },
      });
  }
}
