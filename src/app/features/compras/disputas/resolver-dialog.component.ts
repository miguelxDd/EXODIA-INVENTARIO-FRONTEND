import { ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, inject, input, model, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { COMPRAS_UI, DISPUTA_UI } from '@core/constants';
import { Disputa, ResolucionDisputa } from '@core/models';
import { DisputaService } from '@core/services';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { UiError, serverDetail } from '../ordenes/orden-utils';

@Component({
  selector: 'app-resolver-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, InputNumberModule, MessageModule, SelectModule, TextareaModule,
    FormFieldComponent],
  template: `
    <p-dialog [header]="ui.RESOLVE + ' ' + dispute().numero" [(visible)]="visible" [modal]="true" [draggable]="false" styleClass="dialog-md">
      <form [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
        <app-form-field [label]="ui.RESOLUTION" for="re-resolucion" [control]="form.controls.resolucion"
          [error]="errors.of('resolucion')" [messages]="{ required: ui.REQUIRED }">
          <p-select inputId="re-resolucion" formControlName="resolucion" [options]="resolutions" optionLabel="label" optionValue="value"
            appendTo="body" />
        </app-form-field>
        <app-form-field [label]="ui.AGREED" for="re-importe" [control]="form.controls.importeAcordado"
          [error]="errors.of('importeAcordado')" [messages]="{ required: ui.REQUIRED }">
          <p-inputNumber inputId="re-importe" formControlName="importeAcordado" mode="currency" currency="USD" locale="es-SV" [min]="0" />
        </app-form-field>
        <app-form-field [label]="ui.DETAIL" for="re-detalle" [control]="form.controls.detalle" [error]="errors.of('detalle')"
          [messages]="{ required: ui.REQUIRED }">
          <textarea pTextarea id="re-detalle" formControlName="detalle" rows="3" maxlength="1000"></textarea>
        </app-form-field>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.RESOLVE" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `form { display: flex; flex-direction: column; gap: 0.75rem; }`,
})
export class ResolverDialogComponent implements OnInit {
  private readonly api = inject(DisputaService);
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

  readonly resolutions = (Object.keys(DISPUTA_UI.RESOLUTIONS) as ResolucionDisputa[])
    .map(value => ({ value, label: DISPUTA_UI.RESOLUTIONS[value] }));
  readonly form = new FormGroup({
    resolucion: new FormControl<ResolucionDisputa | null>(null, Validators.required),
    importeAcordado: new FormControl<number | null>(null, Validators.required),
    detalle: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
  });
  readonly errors = serverFieldErrors([this.form]);

  ngOnInit(): void {
    this.form.controls.importeAcordado.setValue(this.dispute().monto);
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
    const { resolucion, importeAcordado, detalle } = this.form.getRawValue();
    this.api.resolver(this.dispute().id, {
      version: this.dispute().version, resolucion: resolucion!, importeAcordado: importeAcordado!, detalle: detalle.trim(),
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: dispute => {
        this.saving.set(false);
        this.visible.set(false);
        this.saved.emit(dispute);
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (this.errors.show(err)) focusFirstError(this.injector);
        else this.error.set(serverDetail(err) || this.ui.SAVE_ERROR);
        if (err.status === 409) this.stale.emit();
      },
    });
  }
}
