import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { switchMap } from 'rxjs';
import { EXPEDIENTE_UI } from '@core/constants';
import { DocumentoExpediente, Expediente, TipoDocumentoImportacion } from '@core/models';
import { ExpedienteImportacionService } from '@core/services';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { downloadBlob } from '@shared/utils/download-blob';
import { readBase64 } from '../archivo-utils';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, failureText, toIsoDate } from '../ordenes/orden-utils';

const MAX_SIZE = 5 * 1024 * 1024;
const TYPES: Record<string, string> = {
  pdf: 'application/pdf', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
};
const typeOf = (file: File): string | undefined => TYPES[file.name.split('.').pop()!.toLowerCase()];

@Component({
  selector: 'app-expediente-documentos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IsoDatePipe, ReactiveFormsModule, ButtonModule, DatePickerModule, InputTextModule, MessageModule, SelectModule,
    TableModule, FormFieldComponent],
  template: `
    <h2>{{ d.TITLE }}</h2>
    @if (file().documentos.length) {
      <p-table [value]="file().documentos" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr><th>{{ d.TYPE }}</th><th>{{ d.NUMBER }}</th><th>{{ d.DATE }}</th><th>{{ d.SHIPMENT }}</th><th></th></tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td>{{ typeLabel(row.tipo) }}</td><td>{{ row.numero ?? '—' }}</td>
            <td>{{ row.fecha ? (row.fecha | isoDate) : '—' }}</td><td>{{ shipmentLabel(row.embarqueId) }}</td>
            <td><p-button [label]="row.nombre" icon="pi pi-download" [text]="true" size="small" [ariaLabel]="d.DOWNLOAD_ARIA(row.nombre)"
              (onClick)="download(row)" /></td>
          </tr>
        </ng-template>
      </p-table>
    } @else {
      <p class="muted">{{ d.EMPTY }}</p>
    }
    @if (error()) { <p-message severity="error" role="alert" [text]="error()!" /> }
    @if (editable()) {
      <form [formGroup]="form" (ngSubmit)="add()" novalidate>
        <div class="form-grid form-grid--2">
          <app-form-field [label]="d.TYPE" for="do-tipo" [control]="form.controls.tipo" [error]="errors.of('tipo')"
            [messages]="{ required: ui.REQUIRED }">
            <p-select inputId="do-tipo" formControlName="tipo" [options]="types" optionLabel="label" optionValue="value" />
          </app-form-field>
          <app-form-field [label]="d.SHIPMENT" for="do-embarque" [error]="errors.of('embarqueId')">
            <p-select inputId="do-embarque" formControlName="embarqueId" [options]="shipments()" optionLabel="label" optionValue="id"
              [showClear]="true" [placeholder]="d.NONE" />
          </app-form-field>
          <app-form-field [label]="d.NUMBER" for="do-numero" [error]="errors.of('numero')">
            <input pInputText id="do-numero" formControlName="numero" maxlength="60" />
          </app-form-field>
          <app-form-field [label]="d.DATE" for="do-fecha" [error]="errors.of('fecha')">
            <p-datepicker inputId="do-fecha" formControlName="fecha" dateFormat="dd/mm/yy" [showIcon]="true" appendTo="body" />
          </app-form-field>
        </div>
        <label class="file">{{ d.FILE }}
          <input type="file" accept=".pdf,.json,.png,.jpg,.jpeg" [attr.aria-invalid]="!!fileError()" (change)="choose($event)" />
        </label>
        @if (fileError(); as message) { <small class="field-error" role="alert">{{ message }}</small> }
        <div class="actions"><p-button type="submit" [label]="d.ADD" icon="pi pi-paperclip" [loading]="saving()" /></div>
      </form>
    }
  `,
  styles: `
    h2 { font-size: 1.15rem; margin-top: 0; }
    .file { display: flex; flex-direction: column; gap: 0.35rem; }
    .actions { display: flex; justify-content: flex-end; margin-top: 0.75rem; }
    .muted { color: var(--p-text-muted-color); }
  `,
})
export class ExpedienteDocumentosComponent {
  private readonly api = inject(ExpedienteImportacionService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  readonly file = input.required<Expediente>();
  readonly editable = input(false);
  readonly changed = output<{ file: Expediente; notice: string }>();

  readonly ui = EXPEDIENTE_UI;
  readonly d = EXPEDIENTE_UI.DOCUMENTS;
  readonly types = (Object.keys(EXPEDIENTE_UI.DOCUMENTS.TYPES) as TipoDocumentoImportacion[])
    .map(value => ({ value, label: EXPEDIENTE_UI.DOCUMENTS.TYPES[value] }));
  readonly shipments = computed(() => this.file().embarques
    .map(e => ({ id: e.id, label: EXPEDIENTE_UI.SHIPMENT.TITLE(e.numero) })));

  readonly form = new FormGroup({
    tipo: new FormControl<TipoDocumentoImportacion | null>(null, Validators.required),
    embarqueId: new FormControl<number | null>(null),
    numero: new FormControl('', { nonNullable: true }),
    fecha: new FormControl<Date | null>(null),
  });
  readonly errors = serverFieldErrors([this.form]);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  private readonly chosen = signal<File | null>(null);
  private readonly localFileError = signal<string | null>(null);
  readonly fileError = computed(() => this.localFileError()
    ?? this.errors.of('contenido') ?? this.errors.of('tipoContenido') ?? this.errors.of('nombre'));
  private input?: HTMLInputElement;

  typeLabel(type: TipoDocumentoImportacion): string { return this.d.TYPES[type]; }

  shipmentLabel(id: number | null): string {
    return this.shipments().find(s => s.id === id)?.label ?? this.d.NONE;
  }

  choose(event: Event): void {
    this.input = event.target as HTMLInputElement;
    const file = this.input.files?.[0] ?? null;
    const valid = !!file && !!typeOf(file) && file.size > 0 && file.size <= MAX_SIZE;
    this.errors.clear();
    this.localFileError.set(file && !valid ? this.d.INVALID_FILE : null);
    this.chosen.set(valid ? file : null);
  }

  add(): void {
    if (this.saving()) return;
    this.error.set(null);
    this.errors.clear();
    this.form.markAllAsTouched();
    const file = this.chosen();
    if (!file) this.localFileError.update(current => current ?? this.d.FILE_REQUIRED);
    if (this.form.invalid || !file) {
      focusFirstError(this.injector);
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    readBase64(file, this.d.READ_ERROR).pipe(
      switchMap(contenido => this.api.adjuntar(this.file().id, {
        tipo: v.tipo!, nombre: file.name.slice(-160), tipoContenido: typeOf(file)!, contenido,
        ...(v.embarqueId === null ? {} : { embarqueId: v.embarqueId }),
        ...(v.numero.trim() ? { numero: v.numero.trim() } : {}),
        ...(v.fecha ? { fecha: toIsoDate(v.fecha) } : {}),
      })),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: updated => {
        this.saving.set(false);
        this.form.reset();
        this.chosen.set(null);
        if (this.input) this.input.value = '';
        this.changed.emit({ file: updated, notice: this.d.ADDED });
      },
      error: (err: UiError) => {
        this.saving.set(false);
        if (this.errors.show(err)) focusFirstError(this.injector);
        else this.error.set(failureText(err, this.ui.SAVE_ERROR));
      },
    });
  }

  download(document: DocumentoExpediente): void {
    this.error.set(null);
    this.api.descargar(this.file().id, document.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => downloadBlob(blob, document.nombre),
      error: () => this.error.set(this.d.DOWNLOAD_ERROR),
    });
  }
}
