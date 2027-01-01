import { ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, computed, inject, input, model, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { COMPRAS_UI, DISPUTA_UI } from '@core/constants';
import { Disputa } from '@core/models';
import { DisputaService } from '@core/services';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { UiError, serverDetail } from '../ordenes/orden-utils';
import { CumplimientoService, OpcionCumplimiento } from './cumplimiento.service';

@Component({
  selector: 'app-cerrar-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, MessageModule, SelectModule, TextareaModule, FormFieldComponent],
  template: `
    <p-dialog [header]="(resolved() ? ui.CLOSE : ui.WITHDRAW) + ' · ' + dispute().numero" [(visible)]="visible" [modal]="true"
      [draggable]="false" styleClass="dialog-md">
      <form [formGroup]="form" (ngSubmit)="save()" novalidate>
        <p class="muted">{{ resolved() ? ui.CLOSE_HINT : ui.WITHDRAW_HINT }}</p>
        @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
        @if (resolved()) {
          @if (loadError()) { <p-message severity="error" [text]="loadError()!" role="alert" /> }
          @else if (options()?.length === 0) { <p-message severity="warn" [text]="ui.NO_FULFILMENT[dispute().resolucion!]" /> }
          <app-form-field [label]="ui.FULFILMENT[dispute().resolucion!]" for="ce-cumplimiento" [control]="form.controls.cumplimientoId"
            [error]="errors.of('cumplimientoId')" [messages]="{ required: ui.REQUIRED }">
            <p-select inputId="ce-cumplimiento" formControlName="cumplimientoId" [options]="options() ?? []" optionLabel="label"
              optionValue="id" [loading]="options() === null && !loadError()" [filter]="true" filterBy="label" appendTo="body" />
          </app-form-field>
        }
        <app-form-field [label]="ui.CLOSE_REASON" for="ce-motivo" [control]="form.controls.motivo" [error]="errors.of('motivo')"
          [messages]="{ required: ui.REQUIRED }">
          <textarea pTextarea id="ce-motivo" formControlName="motivo" rows="3" maxlength="1000"></textarea>
        </app-form-field>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="resolved() ? ui.CLOSE : ui.WITHDRAW" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    form { display: flex; flex-direction: column; gap: 0.75rem; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class CerrarDialogComponent implements OnInit {
  private readonly api = inject(DisputaService);
  private readonly fulfilment = inject(CumplimientoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly ui = DISPUTA_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly visible = model(false);
  readonly dispute = input.required<Disputa>();
  readonly saved = output<Disputa>();
  readonly stale = output<void>();
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly options = signal<OpcionCumplimiento[] | null>(null);
  readonly resolved = computed(() => this.dispute().estado === 'RESUELTA');

  readonly form = new FormGroup({
    cumplimientoId: new FormControl<number | null>(null),
    motivo: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
  });
  readonly errors = serverFieldErrors([this.form]);

  ngOnInit(): void {
    if (!this.resolved()) return;
    this.form.controls.cumplimientoId.addValidators(Validators.required);
    this.fulfilment.opciones(this.dispute()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.options.set(list),
      error: (err: UiError) => this.loadError.set(serverDetail(err) || this.ui.FULFILMENT_ERROR),
    });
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
    this.saving.set(true);
    const { cumplimientoId, motivo } = this.form.getRawValue();
    this.api.cerrar(this.dispute().id, {
      version: this.dispute().version, motivo: motivo.trim(), ...(cumplimientoId === null ? {} : { cumplimientoId }),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: dispute => {
        this.saving.set(false);
        this.visible.set(false);
        this.saved.emit(dispute);
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (this.errors.show(err)) focusFirstError(this.injector);
        else {
          this.error.set(serverDetail(err) || this.ui.SAVE_ERROR);
          if (err.status === 409) this.stale.emit();
        }
      },
    });
  }
}
