import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, OnInit, inject, input, model, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { switchMap } from 'rxjs';
import { COMPRAS_UI, DISPUTA_UI } from '@core/constants';
import { AbrirDisputaRequest, CategoriaDisputa, Disputa, SujetoDisputa } from '@core/models';
import { DisputaService } from '@core/services';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { UiError, serverDetail } from '../ordenes/orden-utils';
import { EvidenciaInputComponent, evidenceOf } from './evidencia-input.component';

@Component({
  selector: 'app-disputa-abrir-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, DialogModule, InputNumberModule, MessageModule, SelectModule,
    TextareaModule, FormFieldComponent, EvidenciaInputComponent],
  template: `
    <p-dialog [header]="ui.HEADING(subjectName())" [(visible)]="visible" [modal]="true" [draggable]="false" styleClass="dialog-md">
      <form [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
        <app-form-field [label]="ui.CATEGORY" for="di-categoria" [control]="form.controls.categoria"
          [error]="errors.of('categoria')" [messages]="{ required: ui.REQUIRED }">
          <p-select inputId="di-categoria" formControlName="categoria" [options]="categories" optionLabel="label" optionValue="value"
            appendTo="body" />
        </app-form-field>
        @if (subject() !== 'FACTURA' && invoices().length) {
          <app-form-field [label]="ui.INVOICE" for="di-factura" [hint]="ui.NO_INVOICE_HINT" [error]="errors.of('facturaId')">
            <p-select inputId="di-factura" formControlName="facturaId" [options]="invoices()" optionLabel="label" optionValue="id"
              [showClear]="true" [placeholder]="ui.NO_INVOICE" appendTo="body" />
          </app-form-field>
        }
        <app-form-field [label]="ui.AMOUNT" for="di-monto" [control]="form.controls.monto" [error]="errors.of('monto')"
          [messages]="{ required: ui.REQUIRED, min: ui.POSITIVE }">
          <p-inputNumber inputId="di-monto" formControlName="monto" mode="currency" currency="USD" locale="es-SV" />
        </app-form-field>
        <app-form-field [label]="ui.REASON" for="di-motivo" [control]="form.controls.motivo" [error]="errors.of('motivo')"
          [messages]="{ required: ui.REQUIRED }">
          <textarea pTextarea id="di-motivo" formControlName="motivo" rows="3" maxlength="1000"></textarea>
        </app-form-field>
        <app-evidencia-input [(file)]="file" [error]="errors.of('evidencia')" />
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button type="button" [label]="ui.OPEN" icon="pi pi-check" [loading]="saving()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `form { display: flex; flex-direction: column; gap: 0.75rem; }`,
  providers: [CurrencyPipe],
})
export class DisputaAbrirDialogComponent implements OnInit {
  private readonly api = inject(DisputaService);
  private readonly money = inject(CurrencyPipe);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly submission = new IdempotentSubmission();

  readonly ui = DISPUTA_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly visible = model(false);
  readonly subject = input.required<SujetoDisputa>();
  readonly subjectId = input.required<number>();
  readonly subjectName = input.required<string>();
  readonly orderId = input.required<number>();
  readonly opened = output<Disputa>();

  readonly categories = (Object.keys(DISPUTA_UI.CATEGORIES) as CategoriaDisputa[])
    .map(value => ({ value, label: DISPUTA_UI.CATEGORIES[value] }));
  readonly invoices = signal<{ id: number; label: string }[]>([]);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly file = signal<File | null>(null);

  readonly form = new FormGroup({
    categoria: new FormControl<CategoriaDisputa | null>(null, Validators.required),
    facturaId: new FormControl<number | null>(null),
    monto: new FormControl<number | null>(null, [Validators.required, Validators.min(0.01)]),
    motivo: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
  });
  readonly errors = serverFieldErrors([this.form]);

  ngOnInit(): void {
    if (this.subject() === 'FACTURA') return;
    // The invoice is optional: without the list the dispute can still be opened.
    this.api.facturasDeOrden(this.orderId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => this.invoices.set(list.filter(f => f.estado !== 'ANULADA').map(f => ({
        id: f.id, label: `${f.numero} · ${f.numeroDocumento} · ${this.money.transform(f.total, 'USD')}`,
      }))),
      error: () => this.invoices.set([]),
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
    const { categoria, facturaId, monto, motivo } = this.form.getRawValue();
    evidenceOf(this.file()).pipe(
      switchMap(evidencia => {
        const request: AbrirDisputaRequest = {
          sujeto: this.subject(), sujetoId: this.subjectId(), categoria: categoria!, monto: monto!, motivo: motivo.trim(),
          ...(facturaId === null ? {} : { facturaId }),
          ...(evidencia ? { evidencia } : {}),
        };
        return this.api.abrir(request, this.submission.keyFor(request));
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: dispute => {
        this.saving.set(false);
        this.visible.set(false);
        this.opened.emit(dispute);
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (this.errors.show(err)) focusFirstError(this.injector);
        else this.error.set(serverDetail(err) || (err as { message?: string }).message || this.ui.SAVE_ERROR);
      },
    });
  }
}
