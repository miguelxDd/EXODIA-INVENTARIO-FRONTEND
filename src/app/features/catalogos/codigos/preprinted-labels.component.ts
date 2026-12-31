import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, Injector } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { LABEL_PREVIEW_UI, LABEL_RANGE_UI } from '@core/constants';
import { RangoEtiquetasResponse } from '@core/models';
import { EtiquetaService } from '@core/services';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { downloadBlob } from '@shared/utils/download-blob';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';

@Component({
  selector: 'app-preprinted-labels',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, ButtonModule, InputNumberModule, MessageModule, SelectModule, FormFieldComponent, FormSectionComponent,
  ],
  template: `
    <app-form-section [panel]="true" [level]="2" [heading]="ui.SECTION" [description]="ui.HELP">
      <form [formGroup]="form" (ngSubmit)="reserve()" novalidate>
        <div class="form-grid">
          <app-form-field [error]="fieldErrors.of('cantidad')" [label]="ui.QUANTITY" for="range-quantity" [control]="form.controls.cantidad" [hint]="ui.QUANTITY_HINT">
            <p-inputNumber inputId="range-quantity" formControlName="cantidad" [min]="1" [max]="500" [useGrouping]="false" />
          </app-form-field>
          <app-form-field [error]="fieldErrors.of('simbologia')" [label]="ui.SYMBOLOGY" for="range-symbology">
            <p-select inputId="range-symbology" formControlName="simbologia" [options]="symbologies" optionLabel="label" optionValue="value"
              appendTo="body" />
          </app-form-field>
        </div>
        <p-button type="submit" [label]="ui.RESERVE" icon="pi pi-download" [loading]="saving()" />
      </form>
      <div aria-live="polite">
        @if (error()) { <p-message severity="error" [text]="error()!" /> }
        @if (reserved(); as range) {
          <p-message severity="success" [text]="ui.DONE(range.desde, range.hasta)" />
          <p-button type="button" [label]="ui.AGAIN" [text]="true" size="small" (onClick)="download(range)" />
        }
      </div>
    </app-form-section>
  `,
})
export class PreprintedLabelsComponent {
  private readonly service = inject(EtiquetaService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submission = new IdempotentSubmission();

  readonly ui = LABEL_RANGE_UI;
  readonly symbologies = [...LABEL_PREVIEW_UI.SYMBOLOGIES];
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly reserved = signal<RangoEtiquetasResponse | null>(null);

  readonly form = new FormGroup({
    cantidad: new FormControl<number | null>(20, [Validators.required, Validators.min(1), Validators.max(500)]),
    simbologia: new FormControl<string>('CODE_128', { nonNullable: true }),
  });

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  reserve(): void {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const { cantidad, simbologia } = this.form.getRawValue();
    const request = { cantidad: cantidad!, simbologia };
    this.saving.set(true);
    this.error.set(null);
    this.service.reservarRango(request, this.submission.keyFor(request)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: range => {
        this.saving.set(false);
        // The next click asks for new codes; only a failed attempt is retried with the same key.
        this.submission.reset();
        this.reserved.set(range);
        this.download(range);
      },
      error: err => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.saving.set(false);
        this.error.set(inventarioErrorMessage(err, LABEL_RANGE_UI.ERROR));
      },
    });
  }

  download(range: RangoEtiquetasResponse): void {
    downloadBlob(new Blob([range.zpl], { type: 'text/plain' }), LABEL_RANGE_UI.FILE(range.desde, range.hasta));
  }
}
