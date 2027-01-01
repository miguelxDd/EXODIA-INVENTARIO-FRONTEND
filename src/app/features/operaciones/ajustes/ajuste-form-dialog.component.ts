import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { INVENTARIO_UI, RESPALDO_UI, FORM_UI, } from '@core/constants';
import { AjusteResponse, CrearAjusteRequest, MotivoAjuste } from '@core/models';
import { AjusteService, WarehouseCacheService } from '@core/services';
import { AdjustmentApproval, InventorySettingsService } from '@core/services/inventory-settings.service';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { ContenedorPickerComponent } from '@shared/components/contenedor-picker/contenedor-picker.component';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { DocumentoRespaldoComponent } from '@shared/components/documento-respaldo/documento-respaldo.component';
import { respaldoForm, respaldoRequest } from '@shared/components/documento-respaldo/respaldo-form';
import { secondSignatureText } from '@core/utils/second-signature';

const UI = INVENTARIO_UI.AJUSTES;
const FORM = INVENTARIO_UI.FORM;

function ajusteLine(fb: NonNullableFormBuilder) {
  return fb.group({
    contenedorId: new FormControl<number | null>(null, Validators.required),
    cantidadNueva: new FormControl<number | null>(null),
    precioNuevo: new FormControl<number | null>(null),
  });
}

type LineGroup = ReturnType<typeof ajusteLine>;

@Component({
  selector: 'app-ajuste-form-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormFieldComponent, FormSectionComponent, ReactiveFormsModule, ButtonModule, DialogModule, InputNumberModule, MessageModule, SelectModule, TextareaModule, ContenedorPickerComponent, DocumentoRespaldoComponent],
  template: `
    <p-dialog [header]="approval() === 'SIEMPRE' ? ui.REQUEST.TITLE : ui.NEW_TITLE" [(visible)]="visible" [modal]="true" [closable]="!saving()" [draggable]="false"
      styleClass="dialog-lg">
      @if (warehouses.bodegasFailed()) {
        <p-message severity="error" [text]="form_.LOAD_OPTIONS_ERROR" />
        <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" size="small" (onClick)="warehouses.loadBodegas(true)" />
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()" id="ajuste-form" class="form" novalidate>
          @if (submitError()) { <p-message class="form-alert" severity="error" [text]="submitError()!" /> }
          @if (approvalNote(); as note) { <p-message class="form-alert" severity="info" [text]="note" /> }
          <app-form-section heading="Datos del ajuste">
            <div class="form-grid">
              <app-form-field [label]="form_.BODEGA" for="aj-bodega" [error]="errors.of('bodegaId')" [control]="form.controls.bodegaId">
                <p-select inputId="aj-bodega" formControlName="bodegaId" [options]="warehouses.bodegaOptions()" [filter]="true" filterBy="label" optionLabel="label" optionValue="id"
                  [placeholder]="form_.BODEGA_PLACEHOLDER" [loading]="warehouses.bodegasLoading()" appendTo="body" [emptyMessage]="form_.NO_BODEGAS" />
              </app-form-field>
              <app-form-field [label]="ui.TYPE" for="aj-tipo" [error]="errors.of('tipoAjusteCodigo')">
                <p-select inputId="aj-tipo" formControlName="tipoAjusteCodigo" [options]="types" optionLabel="label" optionValue="value" appendTo="body" />
              </app-form-field>
              <app-form-field class="span-full" [label]="ui.REASON_CATALOG" for="aj-motivo-lista" [error]="errors.of('motivoAjusteId')">
                <p-select inputId="aj-motivo-lista" formControlName="motivoAjusteId" [options]="reasons()" optionLabel="nombre" optionValue="id"
                  [showClear]="true" [filter]="true" filterBy="nombre" [placeholder]="ui.REASON_CATALOG_PLACEHOLDER"
                  [emptyMessage]="ui.REASONS_EMPTY" appendTo="body" />
              </app-form-field>
              @if (reasonsFailed()) { <p-message class="span-full" severity="warn" [text]="ui.REASONS_ERROR" /> }
              <app-form-field class="span-full" [label]="ui.REASON_DETAIL" for="aj-motivo" [error]="errors.of('motivo')" [control]="form.controls.motivo">
                <textarea pTextarea id="aj-motivo" formControlName="motivo" rows="2" maxlength="2000"></textarea>
              </app-form-field>
            </div>
          </app-form-section>

          <app-form-section [heading]="ui.LINES">
            <p-button sectionActions type="button" [label]="form_.ADD_LINE" icon="pi pi-plus" severity="secondary" size="small" (onClick)="addLine()" />
            <div formArrayName="lineas" class="form-lines">
              @for (line of lines.controls; track line; let i = $index) {
              <div class="form-line" [formGroupName]="i">
                <div class="form-line-header">
                  <strong>{{ formUi.LINE(i + 1) }}</strong>
                  <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true"
                    [ariaLabel]="form_.REMOVE_LINE" [disabled]="lines.length === 1" (onClick)="removeLine(i)" />
                </div>
                <div class="form-grid form-grid--3">
                  <app-form-field [label]="form_.CONTAINER" [for]="'aj-cont-' + i" [error]="errors.of('lineas.' + i + '.contenedorId')" [control]="line.controls.contenedorId">
                    <app-contenedor-picker [inputId]="'aj-cont-' + i" formControlName="contenedorId" [bodegaId]="bodegaId()" purpose="adjust" />
                  </app-form-field>
                  @if (usesQuantity()) {
                    <app-form-field [label]="ui.NEW_QUANTITY" [for]="'aj-qty-' + i" [error]="errors.of('lineas.' + i + '.cantidadNueva')" [control]="line.controls.cantidadNueva">
                      <p-inputNumber [inputId]="'aj-qty-' + i" formControlName="cantidadNueva" [min]="0" [maxFractionDigits]="4" />
                    </app-form-field>
                  }
                  @if (usesPrice()) {
                    <app-form-field [label]="ui.NEW_PRICE" [for]="'aj-price-' + i" [error]="errors.of('lineas.' + i + '.precioNuevo')" [control]="line.controls.precioNuevo">
                      <p-inputNumber [inputId]="'aj-price-' + i" formControlName="precioNuevo" [min]="0" [maxFractionDigits]="4" />
                    </app-form-field>
                  }
                </div>
              </div>
              }
            </div>
          </app-form-section>

          <app-form-section [heading]="respaldoUi.HEADING">
            <app-documento-respaldo [form]="respaldo" idPrefix="aj" [withParty]="true" [server]="errors" />
          </app-form-section>
        </form>
      }
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="visible.set(false)" />
        <p-button type="button" (onClick)="submit()" [label]="approval() === 'SIEMPRE' ? ui.REQUEST.SUBMIT : common.SAVE" icon="pi pi-check" [loading]="saving()" [disabled]="warehouses.bodegasFailed()" />
      </ng-template>
    </p-dialog>
  `,
})
export class AjusteFormDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  readonly formUi = FORM_UI;
  private readonly injector = inject(Injector);
  private readonly ajustes = inject(AjusteService);
  private readonly submission = new IdempotentSubmission();
  readonly warehouses = inject(WarehouseCacheService);
  private readonly settings = inject(InventorySettingsService);
  // Unknown without the permission to read the settings: the server decides either way.
  readonly approval = signal<AdjustmentApproval | null>(null);
  readonly approvalNote = computed(() => {
    const mode = this.approval();
    if (mode === 'SIEMPRE') return this.alwaysNote();
    return mode === 'SOBRE_UMBRAL' ? this.thresholdNote() : null;
  });

  readonly visible = model(false);
  readonly created = output<AjusteResponse>();

  readonly ui = UI;
  readonly alwaysNote = secondSignatureText(UI.REQUEST.ALWAYS, UI.REQUEST.ALWAYS_EXEMPT);
  readonly thresholdNote = secondSignatureText(UI.REQUEST.OVER_THRESHOLD, UI.REQUEST.OVER_THRESHOLD_EXEMPT);
  readonly form_ = FORM;
  readonly common = INVENTARIO_UI.COMMON;
  readonly types = [...UI.TYPES];
  readonly saving = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly bodegaId = signal<number | null>(null);
  readonly usesQuantity = signal(true);
  readonly usesPrice = signal(false);
  readonly reasons = signal<MotivoAjuste[]>([]);
  readonly reasonsFailed = signal(false);
  readonly respaldoUi = RESPALDO_UI;
  readonly respaldo = respaldoForm();

  readonly form = this.fb.group({
    bodegaId: new FormControl<number | null>(null, Validators.required),
    tipoAjusteCodigo: this.fb.control('CANTIDAD', Validators.required),
    motivoAjusteId: new FormControl<number | null>(null),
    motivo: this.fb.control('', Validators.maxLength(2000)),
    lineas: this.fb.array<LineGroup>([]),
  });
  get lines(): FormArray<LineGroup> { return this.form.controls.lineas; }
  readonly errors = serverFieldErrors([this.form, this.respaldo]);

  constructor() {
    effect(() => { if (this.visible()) untracked(() => this.open()); });
    this.form.controls.bodegaId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      this.bodegaId.set(id);
      this.lines.controls.forEach(l => l.controls.contenedorId.setValue(null));
    });
    this.form.controls.tipoAjusteCodigo.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.applyType());
  }

  addLine(): void {
    this.lines.push(ajusteLine(this.fb));
    this.applyType();
  }

  removeLine(index: number): void {
    if (this.lines.length > 1) this.lines.removeAt(index);
  }

  submit(): void {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    this.respaldo.markAllAsTouched();
    if (this.form.invalid || this.respaldo.invalid) {
      focusFirstError(this.injector);
      return;
    }
    this.saving.set(true);
    this.submitError.set(null);
    this.errors.clear();
    const body = this.buildRequest();
    this.ajustes.crear(body, this.submission.keyFor(body)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ajuste => {
        this.saving.set(false);
        this.visible.set(false);
        this.created.emit(ajuste);
      },
      error: err => {
        this.saving.set(false);
        this.submitError.set(inventarioErrorMessage(err, UI.CREATE_ERROR));
        if (this.errors.show(err)) focusFirstError(this.injector);
      },
    });
  }

  private applyType(): void {
    const type = this.form.controls.tipoAjusteCodigo.value;
    const quantity = type === 'CANTIDAD' || type === 'CANTIDAD_PRECIO';
    const price = type === 'PRECIO' || type === 'CANTIDAD_PRECIO';
    this.usesQuantity.set(quantity);
    this.usesPrice.set(price);
    this.lines.controls.forEach(l => {
      this.toggle(l.controls.cantidadNueva, quantity);
      this.toggle(l.controls.precioNuevo, price);
    });
  }

  private toggle(control: FormControl<number | null>, required: boolean): void {
    control.setValidators(required ? [Validators.required, Validators.min(0)] : []);
    if (!required) control.setValue(null);
    control.updateValueAndValidity({ emitEvent: false });
  }

  private buildRequest(): CrearAjusteRequest {
    const v = this.form.getRawValue();
    return {
      bodegaId: v.bodegaId!,
      tipoAjusteCodigo: v.tipoAjusteCodigo,
      motivo: v.motivo.trim() || undefined,
      motivoAjusteId: v.motivoAjusteId ?? undefined,
      lineas: v.lineas.map(l => ({
        contenedorId: l.contenedorId!,
        cantidadNueva: l.cantidadNueva ?? undefined,
        precioNuevo: l.precioNuevo ?? undefined,
      })),
      ...respaldoRequest(this.respaldo),
    };
  }

  private open(): void {
    this.submission.reset();
    this.form.reset({ tipoAjusteCodigo: 'CANTIDAD' });
    this.respaldo.reset();
    this.lines.clear();
    this.addLine();
    this.bodegaId.set(null);
    this.submitError.set(null);
    this.warehouses.loadBodegas();
    this.loadReasons();
    this.loadApproval();
  }

  private loadApproval(): void {
    this.approval.set(null);
    this.settings.settings().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: settings => this.approval.set(settings.ajusteAprobacion ?? null),
      error: () => this.approval.set(null),
    });
  }

  private loadReasons(): void {
    this.reasonsFailed.set(false);
    this.ajustes.motivos().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: reasons => this.reasons.set(reasons),
      error: () => this.reasonsFailed.set(true),
    });
  }
}
