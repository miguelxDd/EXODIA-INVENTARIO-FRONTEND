import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, Injector } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { IMPORTACION_TIPO_LABELS, IMPORTACION_TIPO_REQUISITOS, IMPORTACION_UI, TIPO_DATO_LABELS } from '@core/constants';
import {
  FormatoArchivo, FormatoPlantilla, OpcionesImportacion, TipoDato, TipoImportacion, TipoImportacionInfo,
} from '@core/models';
import { ImportacionService } from '@core/services';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { UiError, downloadBlob, formatBytes } from './importacion-utils';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { forbiddenText } from '@core/utils/api-error';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';

const MAX_BYTES = 10 * 1024 * 1024;
const EXTENSIONS = ['.csv', '.txt', '.xlsx', '.json'];

type MappingRow = FormGroup<{ encabezado: FormControl<string>; campo: FormControl<string> }>;

@Component({
  selector: 'app-importacion-nueva-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormFieldComponent, FormSectionComponent, 
    ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, MessageModule, ProgressSpinnerModule, SelectModule,
    TableModule, TagModule,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button [label]="ui.BACK" icon="pi pi-history" severity="secondary" [outlined]="true" routerLink="/importacion/historial" />
    </div>

    @if (loadingTypes()) {
      <div class="loading-center"><p-progress-spinner strokeWidth="4" styleClass="w-3rem h-3rem" /></div>
    } @else if (typesError()) {
      <div class="note" role="alert">
        <p-message severity="error" [text]="typesError()!" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="loadTypes()" />
      </div>
    } @else if (types().length === 0) {
      <p-message severity="info" [text]="ui.TYPES_EMPTY" />
    } @else {
      <form [formGroup]="form" (ngSubmit)="submit()" class="form wizard">
        <app-form-section [panel]="true" [level]="2" [heading]="ui.STEP_TYPE">
          <app-form-field [error]="fieldErrors.of('tipo')" class="type-field" [label]="ui.TYPE_LABEL" for="tipo" [control]="form.controls.tipo">
            <p-select inputId="tipo" formControlName="tipo" [options]="typeOptions()" optionLabel="label" optionValue="value"
              [placeholder]="ui.TYPE_PLACEHOLDER" appendTo="body" />
          </app-form-field>

          @if (selected(); as info) {
            <p class="muted">{{ info.descripcion }}</p>
            <p-message severity="info" [text]="requirements[info.tipo]" />

            <h3>{{ ui.COLUMNS_TITLE }}</h3>
            <p class="muted">{{ ui.COLUMNS_HINT }}</p>
            <p-table [value]="info.columnas" styleClass="p-datatable-sm" [scrollable]="true">
              <ng-template #header>
                <tr>
                  <th>{{ ui.COLUMN.NAME }}</th>
                  <th>{{ ui.COLUMN.REQUIRED }}</th>
                  <th>{{ ui.COLUMN.TYPE }}</th>
                  <th>{{ ui.COLUMN.EXAMPLE }}</th>
                  <th>{{ ui.COLUMN.DESCRIPTION }}</th>
                </tr>
              </ng-template>
              <ng-template #body let-col>
                <tr>
                  <td><code>{{ col.nombre }}</code></td>
                  <td>
                    @if (col.obligatoria) { <p-tag [value]="common.YES" severity="danger" /> }
                    @else { <span class="muted">{{ common.NO }}</span> }
                  </td>
                  <td>{{ dataType(col.tipo) }}</td>
                  <td>{{ col.ejemplo ?? common.NO_VALUE }}</td>
                  <td>
                    {{ col.descripcion ?? common.NO_VALUE }}
                    @if (col.valores?.length) { <br /><small class="muted">{{ ui.VALUES(col.valores.join(', ')) }}</small> }
                  </td>
                </tr>
              </ng-template>
            </p-table>

            <div class="actions">
              <p-button [label]="ui.TEMPLATE_CSV" icon="pi pi-download" severity="secondary" [outlined]="true"
                [loading]="downloading() === 'csv'" (onClick)="downloadTemplate('csv')" />
              <p-button [label]="ui.TEMPLATE_XLSX" icon="pi pi-file-excel" severity="secondary" [outlined]="true"
                [loading]="downloading() === 'xlsx'" (onClick)="downloadTemplate('xlsx')" />
            </div>
            @if (templateError()) { <p-message severity="error" [text]="templateError()!" /> }
          }
        </app-form-section>

        <app-form-section [panel]="true" [level]="2" [heading]="ui.STEP_FILE">
          <div class="file-row">
            <input #picker type="file" class="sr-only" accept=".csv,.txt,.xlsx,.json" [attr.aria-label]="ui.FILE_ARIA"
              (change)="onFile($event)" />
            <p-button [label]="file() ? ui.FILE_CHANGE : ui.FILE_CHOOSE" icon="pi pi-folder-open" severity="secondary"
              (onClick)="picker.click()" />
            <span class="file-name" aria-live="polite">
              @if (file(); as f) { <strong>{{ f.name }}</strong> <span class="muted">({{ size(f.size) }})</span> }
              @else { <span class="muted">{{ ui.FILE_NONE }}</span> }
            </span>
          </div>
          @if (fileError()) { <p-message severity="error" [text]="fileError()!" /> }

          <h3>{{ ui.OPTIONS_TITLE }}</h3>
          <p class="field-hint">{{ ui.OPTIONS_HINT }}</p>
          <div class="form-grid form-grid--3">
            <app-form-field [error]="fieldErrors.of('separador')" [label]="ui.SEPARATOR" for="separador">
              <p-select inputId="separador" formControlName="separador" [options]="separators" optionLabel="label"
                optionValue="value" appendTo="body" />
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('hoja')" [label]="ui.SHEET" for="hoja">
              <input id="hoja" pInputText formControlName="hoja" [placeholder]="ui.SHEET_PLACEHOLDER" maxlength="100" />
            </app-form-field>
            <app-form-field [error]="fieldErrors.of('formato')" [label]="ui.FORMAT" for="formato">
              <p-select inputId="formato" formControlName="formato" [options]="formats" optionLabel="label"
                optionValue="value" appendTo="body" />
            </app-form-field>
          </div>

          <h3>{{ ui.MAPPING_TITLE }}</h3>
          <p class="muted">{{ ui.MAPPING_HINT }}</p>
          <div formArrayName="mapeo" class="mapping">
            @for (row of mapping.controls; track row; let i = $index) {
              <div class="mapping-row" [formGroupName]="i">
                <input pInputText formControlName="encabezado" [attr.aria-label]="ui.MAPPING_HEADER"
                  [placeholder]="ui.MAPPING_HEADER" maxlength="100" />
                <i class="pi pi-arrow-right muted" aria-hidden="true"></i>
                <p-select formControlName="campo" [options]="fieldOptions()" optionLabel="label" optionValue="value"
                  [ariaLabel]="ui.MAPPING_FIELD" [placeholder]="ui.MAPPING_FIELD" appendTo="body" />
                <p-button icon="pi pi-trash" severity="secondary" [text]="true" [rounded]="true"
                  [ariaLabel]="ui.MAPPING_REMOVE" (onClick)="removeMapping(i)" />
              </div>
            }
            <div><p-button [label]="ui.MAPPING_ADD" icon="pi pi-plus" severity="secondary" [text]="true" (onClick)="addMapping()" /></div>
          </div>

          @if (submitError()) {
            <div role="alert"><p-message severity="error" [text]="submitError()!" /></div>
          }
          <div class="actions">
            <p-button type="submit" [label]="submitting() ? ui.SUBMITTING : ui.SUBMIT" icon="pi pi-check-circle"
              [loading]="submitting()" [disabled]="!form.value.tipo || !file()" />
          </div>
        </app-form-section>
      </form>
    }
  `,
  styles: `
    .wizard { max-width: 64rem; }
    h3 { margin: 0.5rem 0 0; font-size: 1rem; }
    p { margin: 0; }
    .muted { color: var(--p-text-muted-color); }
    .type-field { max-width: 24rem; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .file-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }
    .file-name { overflow-wrap: anywhere; }
    .mapping { display: flex; flex-direction: column; gap: 0.5rem; }
    .mapping-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .mapping-row input { flex: 1 1 12rem; }
    .mapping-row p-select { flex: 1 1 12rem; }
    .note { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
  `,
})
export class ImportacionNuevaPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly importaciones = inject(ImportacionService);
  private readonly router = inject(Router);
  private readonly submission = new IdempotentSubmission();

  readonly ui = IMPORTACION_UI.NEW;
  readonly common = IMPORTACION_UI.COMMON;
  readonly requirements = IMPORTACION_TIPO_REQUISITOS;
  readonly dataTypes = TIPO_DATO_LABELS;
  readonly separators = [...IMPORTACION_UI.NEW.SEPARATORS];
  readonly formats = [...IMPORTACION_UI.NEW.FORMATS];
  readonly size = formatBytes;

  readonly form = new FormGroup({
    tipo: new FormControl<TipoImportacion | null>(null),
    separador: new FormControl('', { nonNullable: true }),
    hoja: new FormControl('', { nonNullable: true }),
    formato: new FormControl<'' | FormatoArchivo>('', { nonNullable: true }),
    mapeo: new FormArray<MappingRow>([]),
  });

  readonly types = signal<TipoImportacionInfo[]>([]);
  readonly loadingTypes = signal(true);
  readonly typesError = signal<string | null>(null);
  readonly selectedType = signal<TipoImportacion | null>(null);
  readonly file = signal<File | null>(null);
  readonly fileError = signal<string | null>(null);
  readonly downloading = signal<FormatoPlantilla | null>(null);
  readonly templateError = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly submitError = signal<string | null>(null);

  readonly typeOptions = computed(() => this.types().map(t => ({ value: t.tipo, label: IMPORTACION_TIPO_LABELS[t.tipo] ?? t.tipo })));
  readonly selected = computed(() => this.types().find(t => t.tipo === this.selectedType()) ?? null);
  readonly fieldOptions = computed(() => (this.selected()?.columnas ?? []).map(c => ({ value: c.nombre, label: c.nombre })));

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    this.form.controls.tipo.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(tipo => {
      this.selectedType.set(tipo);
      this.mapping.clear();
      this.templateError.set(null);
    });
    this.loadTypes();
  }

  dataType(tipo: TipoDato): string { return this.dataTypes[tipo]; }

  get mapping(): FormArray<MappingRow> { return this.form.controls.mapeo; }

  loadTypes(): void {
    this.loadingTypes.set(true);
    this.typesError.set(null);
    this.importaciones.tipos().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: types => { this.types.set(types); this.loadingTypes.set(false); },
      error: (err: UiError) => {
        this.typesError.set(err.status === 403 ? forbiddenText(err, this.common.FORBIDDEN_HINT) : err.userMessage ?? this.ui.TYPES_ERROR);
        this.loadingTypes.set(false);
      },
    });
  }

  addMapping(): void {
    this.mapping.push(new FormGroup({
      encabezado: new FormControl('', { nonNullable: true }),
      campo: new FormControl('', { nonNullable: true }),
    }));
  }

  removeMapping(index: number): void { this.mapping.removeAt(index); }

  downloadTemplate(format: FormatoPlantilla): void {
    const tipo = this.form.value.tipo;
    if (!tipo) { return; }
    this.downloading.set(format);
    this.templateError.set(null);
    this.importaciones.plantilla(tipo, format).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => {
        downloadBlob(blob, `plantilla-${tipo.toLowerCase().replaceAll('_', '-')}.${format}`);
        this.downloading.set(null);
      },
      error: () => { this.templateError.set(this.ui.TEMPLATE_ERROR); this.downloading.set(null); },
    });
  }

  onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const picked = input.files?.[0] ?? null;
    this.fileError.set(null);
    this.submitError.set(null);
    if (!picked) { return; }
    if (!EXTENSIONS.some(ext => picked.name.toLowerCase().endsWith(ext))) {
      this.file.set(null);
      this.fileError.set(this.ui.FILE_BAD_TYPE);
    } else if (picked.size > MAX_BYTES) {
      this.file.set(null);
      this.fileError.set(this.ui.FILE_TOO_BIG);
    } else {
      this.file.set(picked);
    }
    input.value = '';
  }

  submit(): void {
    const tipo = this.form.value.tipo;
    const file = this.file();
    if (!tipo || !file || this.submitting()) { return; }
    const options = this.options();
    const key = this.submission.keyFor({ tipo, options, name: file.name, size: file.size, modified: file.lastModified });
    this.submitting.set(true);
    this.submitError.set(null);
    this.importaciones.crear(file, tipo, options, key).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: created => void this.router.navigate(['/importacion', created.id]),
      error: (err: UiError) => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.submitting.set(false);
        this.submitError.set(this.submitMessage(err));
      },
    });
  }

  private options(): OpcionesImportacion {
    const { separador, hoja, formato, mapeo } = this.form.getRawValue();
    const result: OpcionesImportacion = {};
    if (separador) { result.separador = separador; }
    if (hoja.trim()) { result.hoja = hoja.trim(); }
    if (formato) { result.formato = formato; }
    const pairs = mapeo.filter(row => row.encabezado.trim() && row.campo);
    if (pairs.length > 0) { result.mapeo = Object.fromEntries(pairs.map(row => [row.encabezado.trim(), row.campo])); }
    return result;
  }

  private submitMessage(err: UiError): string {
    switch (err.status) {
      case 403: return forbiddenText(err, this.common.FORBIDDEN_HINT);
      case 409: return this.ui.ERROR_409;
      case 413: return this.ui.ERROR_413;
      case 422: return err.userMessage ? `${this.ui.ERROR_422} (${err.userMessage})` : this.ui.ERROR_422;
      default: return err.userMessage ?? this.ui.ERROR_DEFAULT;
    }
  }
}
