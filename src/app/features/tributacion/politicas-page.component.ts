import { PercentPipe, CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, Injector, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { POLITICAS_IVA_UI, TRIBUTACION_UI } from '@core/constants';
import { CodigoPolitica, PoliticaFiscal } from '@core/models';
import { TributacionService } from '@core/services';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { command, resource } from '@shared/utils/resource';
import { secondSignatureText } from '@core/utils/second-signature';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';
import { IsoDatePipe } from '../compras/ordenes/iso-date.pipe';

@Component({
  selector: 'app-politicas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [ApprovalNoteComponent, PercentPipe, CurrencyPipe, IsoDatePipe, ReactiveFormsModule, ButtonModule, DialogModule, InputNumberModule, InputTextModule,
    MessageModule, SelectModule, TableModule, TagModule, ToastModule, FormFieldComponent, LoadErrorComponent, UsuarioNombreComponent,
    RequiereDirective, RequiereDeshabilitarDirective],
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <p-button *appRequiere="'tributacion.politica.registrar'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="open()" />
    </div>
    <section class="surface-panel">
      @if (validating.error()) { <p-message severity="error" role="alert" [text]="validating.error()!" /> }
      @if (items.error()) {
        <app-load-error [message]="items.error()!" (retry)="load()" />
      } @else {
        <p-table [value]="items.data() ?? []" [loading]="items.loading()" styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.CODE }}</th><th>{{ ui.RATE }}</th><th>{{ ui.MINIMUM }}</th><th>{{ ui.FROM }}</th><th>{{ ui.TO }}</th>
              <th>{{ common.STATE }}</th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ codeName(row) }}</td>
              <td>{{ row.tasa | percent: '1.0-2' }}</td>
              <td>{{ row.montoMinimo | currency: 'USD' : 'symbol' : '1.2-2' }}</td>
              <td>{{ row.vigenteDesde | isoDate }}</td>
              <td>{{ row.vigenteHasta | isoDate }}</td>
              <td>
                <p-tag [value]="stateName(row)" [severity]="row.estado === 'VALIDADA' ? 'success' : 'warn'" />
                @if (row.validadaPor) { <span class="muted">{{ ui.VALIDATED_BY }} <app-usuario-nombre [id]="row.validadaPor" /></span> }
                <app-approval-note [note]="row.notaAprobacion" />
                @if (row.estado === 'PENDIENTE') {
                  <p-button appRequiereDeshabilitar="tributacion.politica.validar" [label]="ui.VALIDATE" icon="pi pi-check" [text]="true"
                    [ariaLabel]="ui.VALIDATE_LABEL(codeName(row))" [loading]="validating.busy()" (onClick)="validate(row)" />
                }
              </td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="6" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </section>
    <p-dialog [header]="ui.NEW" [(visible)]="visible" [modal]="true" styleClass="dialog-sm">
      <form [formGroup]="form" (ngSubmit)="save()" class="form">
        @if (saving.error()) { <p-message severity="error" role="alert" [text]="saving.error()!" /> }
        <app-form-field [error]="saving.of('codigo')" [label]="ui.CODE" for="codigo" [control]="form.controls.codigo">
          <p-select inputId="codigo" formControlName="codigo" [options]="codes" optionLabel="label" optionValue="value" appendTo="body" />
        </app-form-field>
        <app-form-field [error]="saving.of('tasa')" [label]="ui.RATE" for="tasa" [control]="form.controls.tasa">
          <p-inputNumber inputId="tasa" formControlName="tasa" [min]="0" [max]="100" [maxFractionDigits]="2" locale="en-US" />
        </app-form-field>
        <app-form-field [error]="saving.of('montoMinimo')" [label]="ui.MINIMUM" for="minimo">
          <p-inputNumber inputId="minimo" formControlName="montoMinimo" mode="currency" currency="USD" locale="en-US" [min]="0" />
        </app-form-field>
        <app-form-field [error]="saving.of('vigenteDesde')" [label]="ui.FROM" for="desde" [control]="form.controls.vigenteDesde">
          <input pInputText type="date" id="desde" formControlName="vigenteDesde" />
        </app-form-field>
        <button type="submit" class="sr-only">{{ common.SAVE }}</button>
      </form>
      <ng-template #footer>
        <p-button [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="visible.set(false)" />
        <p-button [label]="common.SAVE" [loading]="saving.busy()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
  `,
  styles: `.muted { color: var(--p-text-muted-color); font-size: 0.85rem; margin-left: 0.5rem; }`,
})
export class PoliticasPageComponent {
  private readonly api = inject(TributacionService);
  private readonly toast = inject(MessageService);
  private readonly injector = inject(Injector);
  private readonly submission = new IdempotentSubmission();

  readonly ui = POLITICAS_IVA_UI;
  readonly saved = secondSignatureText(this.ui.SAVED, this.ui.SAVED_EXEMPT);
  readonly common = TRIBUTACION_UI;
  readonly codes = Object.entries(POLITICAS_IVA_UI.CODES).map(([value, label]) => ({ value, label }));
  readonly items = resource<PoliticaFiscal[]>();
  readonly validating = command();
  readonly visible = signal(false);
  readonly form = new FormGroup({
    codigo: new FormControl<CodigoPolitica | null>(null, Validators.required),
    tasa: new FormControl<number | null>(null, [Validators.required, Validators.min(0), Validators.max(100)]),
    montoMinimo: new FormControl<number | null>(null),
    vigenteDesde: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  readonly saving = command(['codigo', 'tasa', 'montoMinimo', 'vigenteDesde'], this.form);

  constructor() {
    this.load();
  }

  codeName(row: PoliticaFiscal): string { return POLITICAS_IVA_UI.CODES[row.codigo]; }
  stateName(row: PoliticaFiscal): string { return POLITICAS_IVA_UI.STATES[row.estado]; }

  load(): void {
    this.items.load(this.api.politicas());
  }

  open(): void {
    this.form.reset();
    this.saving.reset();
    this.visible.set(true);
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const value = this.form.getRawValue();
    // The API takes the rate as a fraction with four decimals.
    const body = {
      codigo: value.codigo!, tasa: Math.round(value.tasa! * 100) / 10000, montoMinimo: value.montoMinimo,
      vigenteDesde: value.vigenteDesde,
    };
    this.saving.run(this.api.crearPolitica(body, this.submission.keyFor(body)), () => {
      this.visible.set(false);
      this.submission.reset();
      this.toast.add({ severity: 'success', summary: this.saved() });
      this.load();
    });
  }

  validate(row: PoliticaFiscal): void {
    this.validating.run(this.api.validarPolitica(row.id), () => {
      this.toast.add({ severity: 'success', summary: this.ui.VALIDATED });
      this.load();
    });
  }
}
