import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, input, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormRecord, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { Subscription } from 'rxjs';
import { FORM_UI } from '@core/constants';
import { toIsoDay } from '@core/utils/iso-day';
import { ServerFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { errorText } from '@shared/utils/resource';
import { FechaInicialDirective } from '../../directives/fecha-inicial.directive';

export type DataValue = string | number | boolean | Date | null;
export type DataValues = Record<string, DataValue>;

export interface DataField {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'money' | 'integer' | 'select' | 'date' | 'checkbox';
  options?: readonly { value: string | number | boolean; label: string }[];
  required?: boolean;
  value?: DataValue;
  min?: number;
  max?: number;
  maxLength?: number;
  pattern?: RegExp;
  hint?: string;
  /** Hidden fields are left out of the emitted values. */
  when?: (values: DataValues) => boolean;
}

/** Short command forms: the fields are declared, dates come out as ISO days and blank text as null. */
@Component({
  selector: 'app-data-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, CheckboxModule, DatePickerModule, FechaInicialDirective, DialogModule, InputNumberModule, InputTextModule,
    MessageModule, SelectModule, TextareaModule, FormFieldComponent],
  template: `
    <p-dialog [header]="heading()" [(visible)]="visible" [modal]="true" [draggable]="false" styleClass="dialog-sm">
      <form [formGroup]="form" (ngSubmit)="submit()" class="form">
        @if (help()) { <p>{{ help() }}</p> }
        @if (banner()) { <p-message severity="error" role="alert" [text]="banner()" /> }
        @for (field of shown(); track field.key) {
          @if (field.type === 'checkbox') {
            <div class="form-check">
              <p-checkbox [inputId]="'data-' + field.key" [formControlName]="field.key" [binary]="true" />
              <label [for]="'data-' + field.key">{{ field.label }}</label>
            </div>
          } @else {
            <app-form-field [label]="field.label" [for]="'data-' + field.key" [control]="form.controls[field.key]"
              [hint]="field.hint ?? ''" [error]="serverErrors.of(field.key)">
              @switch (field.type) {
                @case ('textarea') {
                  <textarea pTextarea rows="3" [id]="'data-' + field.key" [formControlName]="field.key"
                    [maxlength]="field.maxLength ?? 500"></textarea>
                }
                @case ('money') {
                  <p-inputnumber [inputId]="'data-' + field.key" [formControlName]="field.key" mode="currency" currency="USD"
                    locale="en-US" [min]="field.min" [max]="field.max" />
                }
                @case ('integer') {
                  <p-inputnumber [inputId]="'data-' + field.key" [formControlName]="field.key" [useGrouping]="false"
                    [min]="field.min" [max]="field.max" />
                }
                @case ('select') {
                  <p-select [inputId]="'data-' + field.key" [formControlName]="field.key" [options]="$any(field.options ?? [])"
                    optionLabel="label" optionValue="value" [filter]="(field.options?.length ?? 0) > 8" [showClear]="!field.required"
                    appendTo="body" />
                }
                @case ('date') {
                  <p-datepicker appFechaInicial [inputId]="'data-' + field.key" [formControlName]="field.key" dateFormat="dd/mm/yy"
                    [showIcon]="true" appendTo="body" />
                }
                @default {
                  <input pInputText [id]="'data-' + field.key" [formControlName]="field.key" [maxlength]="field.maxLength ?? 250" />
                }
              }
            </app-form-field>
          }
        }
        <button type="submit" class="sr-only">{{ confirmLabel() }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="cancel" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="confirmLabel()" [severity]="danger() ? 'danger' : undefined" [loading]="busy()"
          (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
})
export class DataDialogComponent {
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private changes?: Subscription;

  readonly visible = model(false);
  readonly heading = input.required<string>();
  readonly confirmLabel = input.required<string>();
  readonly fields = input.required<readonly DataField[]>();
  readonly help = input('');
  readonly error = input('');
  /** The rejected request: each field error goes under its field and the rest to the top, over `error`. */
  readonly failure = input<unknown>(null);
  readonly busy = input(false);
  readonly danger = input(false);
  readonly confirmed = output<DataValues>();

  readonly serverErrors = new ServerFieldErrors();
  readonly banner = computed(() => this.failure() ? errorText(this.failure(), this.shown().map(field => field.key)) : this.error());

  readonly cancel = FORM_UI.REASON.CANCEL;
  form = new FormRecord<FormControl<DataValue>>({});
  readonly shown = signal<readonly DataField[]>([]);

  constructor() {
    effect(() => {
      const failure = this.failure();
      untracked(() => {
        if (!failure) this.serverErrors.clear();
        else if (this.serverErrors.show(failure)) focusFirstError(this.injector);
      });
    });
    effect(() => {
      if (this.visible()) untracked(() => this.build());
    });
    // Options usually arrive after the dialog is open.
    effect(() => {
      this.fields();
      untracked(() => {
        if (this.visible() && Object.keys(this.form.controls).length) {
          this.applyDefaults();
          this.refresh();
        }
      });
    });
  }

  values(): DataValues {
    const raw = this.form.getRawValue();
    return Object.fromEntries(this.shown().map(field => {
      const value = raw[field.key];
      if (value instanceof Date) return [field.key, toIsoDay(value)];
      return [field.key, typeof value === 'string' ? value.trim() || null : value];
    }));
  }

  submit(): void {
    if (this.busy()) return;
    const hidden = this.fields().filter(field => !this.shown().includes(field));
    for (const field of hidden) this.form.controls[field.key].disable({ emitEvent: false });
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
    } else {
      this.confirmed.emit(this.values());
    }
    for (const field of hidden) this.form.controls[field.key].enable({ emitEvent: false });
  }

  private build(): void {
    this.changes?.unsubscribe();
    this.form = new FormRecord<FormControl<DataValue>>({});
    for (const field of this.fields()) {
      const validators = [];
      if (field.required) validators.push(Validators.required);
      if (field.required && (field.type === 'text' || field.type === 'textarea')) validators.push(notBlank);
      if (field.min !== undefined) validators.push(Validators.min(field.min));
      if (field.max !== undefined) validators.push(Validators.max(field.max));
      if (field.pattern) validators.push(Validators.pattern(field.pattern));
      const initial = field.value ?? (field.type === 'checkbox' ? false : field.type === 'text' || field.type === 'textarea' ? '' : null);
      this.form.addControl(field.key, new FormControl<DataValue>(initial, validators));
    }
    this.refresh();
    this.changes = this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.serverErrors.clear();
      this.refresh();
    });
  }

  /** A default that arrives with late options fills a field nobody has touched. */
  private applyDefaults(): void {
    for (const field of this.fields()) {
      const control = this.form.controls[field.key];
      if (field.value !== undefined && control?.pristine && control.value === null) control.setValue(field.value, { emitEvent: false });
    }
  }

  private refresh(): void {
    const raw = this.form.getRawValue();
    this.shown.set(this.fields().filter(field => !field.when || field.when(raw)));
  }
}
