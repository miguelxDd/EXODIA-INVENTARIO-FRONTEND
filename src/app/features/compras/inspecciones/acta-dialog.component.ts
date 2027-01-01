import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, inject, input, model, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { TextareaModule } from 'primeng/textarea';
import { Observable, map, of, switchMap } from 'rxjs';
import { COMPRAS_UI, INSPECCION_UI } from '@core/constants';
import { ActaInspeccionRequest, InspeccionRecepcion, LineaInspeccion } from '@core/models';
import { InspeccionService } from '@core/services';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { readBase64 } from '../archivo-utils';
import { UiError, serverDetail } from '../ordenes/orden-utils';

const MAX_SIZE = 2 * 1024 * 1024;
const TYPES: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
const typeOf = (file: File): string | undefined => TYPES[file.name.split('.').pop()!.toLowerCase()];

type LineForm = FormGroup<{
  aceptada: FormControl<number | null>; rechazada: FormControl<number | null>; motivo: FormControl<string>;
}>;

@Component({
  selector: 'app-acta-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, ReactiveFormsModule, ButtonModule, DialogModule, InputNumberModule, InputTextModule, MessageModule,
    TextareaModule, FormFieldComponent, ProductoLabelComponent],
  template: `
    <p-dialog [header]="ui.REPORT.HEADING(inspection().numero)" [(visible)]="visible" [modal]="true" [draggable]="false" styleClass="dialog-lg">
      <form [formGroup]="form" (ngSubmit)="save()" novalidate>
        <p class="muted">{{ ui.REPORT.HELP }}</p>
        @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
        @if (errors.of('lineas'); as message) { <p-message severity="error" [text]="message" role="alert" /> }
        <div formArrayName="lineas">
          @for (line of pending; track line.id; let i = $index) {
            <fieldset [formGroupName]="i">
              <legend><app-producto-label [id]="line.productoId" /></legend>
              <small class="muted">{{ ui.REPORT.PENDING }}: {{ line.porInspeccionar | number: '1.0-6' }}</small>
              <div class="line">
                <app-form-field [label]="ui.REPORT.ACCEPTED" [for]="'ac-ok-' + line.id" [error]="errors.of('lineas.' + i + '.aceptada')">
                  <p-inputNumber [inputId]="'ac-ok-' + line.id" formControlName="aceptada" [min]="0" [maxFractionDigits]="6" />
                </app-form-field>
                <app-form-field [label]="ui.REPORT.REJECTED" [for]="'ac-no-' + line.id" [error]="errors.of('lineas.' + i + '.rechazada')">
                  <p-inputNumber [inputId]="'ac-no-' + line.id" formControlName="rechazada" [min]="0" [maxFractionDigits]="6" />
                </app-form-field>
                <app-form-field [label]="ui.REPORT.REASON" [for]="'ac-mot-' + line.id" [error]="errors.of('lineas.' + i + '.motivo')">
                  <input pInputText [id]="'ac-mot-' + line.id" formControlName="motivo" maxlength="500" />
                </app-form-field>
              </div>
            </fieldset>
          }
        </div>
        <app-form-field [label]="ui.REPORT.NOTES" for="ac-obs" [control]="form.controls.observacion" [error]="errors.of('observacion')"
          [messages]="{ required: ui.REQUIRED }">
          <textarea pTextarea id="ac-obs" formControlName="observacion" rows="3" maxlength="1000"></textarea>
        </app-form-field>
        <label class="file">{{ ui.REPORT.EVIDENCE }}
          <input type="file" accept=".pdf,.png,.jpg,.jpeg" (change)="choose($event)" />
          @if (fileError() ?? errors.of('evidencia'); as message) { <small class="field-error" role="alert">{{ message }}</small> }
        </label>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.REPORT.SAVE" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    fieldset { border: 0; border-bottom: 1px solid var(--p-content-border-color); margin: 0 0 0.75rem; padding: 0 0 0.5rem; }
    .line { display: grid; gap: 0.75rem; grid-template-columns: 1fr 1fr 2fr; }
    .muted { color: var(--p-text-muted-color); }
    .file { display: flex; flex-direction: column; gap: 0.35rem; }
    @media (max-width: 40rem) { .line { grid-template-columns: 1fr; } }
  `,
})
export class ActaDialogComponent implements OnInit {
  private readonly api = inject(InspeccionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly submission = new IdempotentSubmission();

  readonly ui = INSPECCION_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly visible = model(false);
  readonly inspection = input.required<InspeccionRecepcion>();
  readonly saved = output<InspeccionRecepcion>();
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly fileError = signal<string | null>(null);
  private file: File | null = null;
  pending: LineaInspeccion[] = [];

  readonly form = new FormGroup({
    lineas: new FormArray<LineForm>([]),
    observacion: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
  });
  readonly errors = serverFieldErrors([this.form]);

  ngOnInit(): void {
    this.pending = this.inspection().lineas.filter(l => l.porInspeccionar > 0);
    for (const line of this.pending) {
      this.form.controls.lineas.push(new FormGroup({
        aceptada: new FormControl<number | null>(line.porInspeccionar),
        rechazada: new FormControl<number | null>(0),
        motivo: new FormControl('', { nonNullable: true }),
      }));
    }
  }

  choose(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    const valid = !!file && !!typeOf(file) && file.size > 0 && file.size <= MAX_SIZE;
    this.fileError.set(file && !valid ? this.ui.REPORT.INVALID_FILE : null);
    this.file = valid ? file : null;
  }

  /** Lines with something decided, and the row each came from. */
  decided(): { lineas: ActaInspeccionRequest['lineas']; rows: number[] } {
    const rows: number[] = [];
    const lineas = this.form.controls.lineas.getRawValue().flatMap((v, i) => {
      const aceptada = v.aceptada ?? 0;
      const rechazada = v.rechazada ?? 0;
      if (!aceptada && !rechazada) return [];
      rows.push(i);
      return [{ lineaId: this.pending[i].id, aceptada, rechazada, ...(v.motivo.trim() ? { motivo: v.motivo.trim() } : {}) }];
    });
    return { lineas, rows };
  }

  save(): void {
    if (this.saving()) return;
    this.error.set(null);
    this.errors.clear();
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const { lineas, rows } = this.decided();
    if (!lineas.length) {
      this.error.set(this.ui.REPORT.NOTHING);
      return;
    }
    const file = this.file;
    if (!file && lineas.some(l => l.rechazada > 0)) {
      this.fileError.set(this.ui.REPORT.EVIDENCE_REQUIRED);
      return;
    }
    this.saving.set(true);
    const evidence$: Observable<ActaInspeccionRequest['evidencia']> = file
      ? readBase64(file, this.ui.REPORT.READ_ERROR).pipe(
        map(contenido => ({ nombre: file.name.slice(-160), tipo: typeOf(file)!, contenido })))
      : of(undefined);
    evidence$.pipe(
      switchMap(evidencia => {
        const request: ActaInspeccionRequest = {
          version: this.inspection().version, observacion: this.form.controls.observacion.value.trim(), lineas,
          ...(evidencia ? { evidencia } : {}),
        };
        return this.api.registrarActa(this.inspection().id, request, this.submission.keyFor(request));
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: inspection => {
        this.saving.set(false);
        this.visible.set(false);
        this.saved.emit(inspection);
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (!this.errors.show(err, { lineas: rows })) {
          this.error.set(serverDetail(err) || (err as { message?: string }).message || this.ui.SAVE_ERROR);
        }
      },
    });
  }
}
