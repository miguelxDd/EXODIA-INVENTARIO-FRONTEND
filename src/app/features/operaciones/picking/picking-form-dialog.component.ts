import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { Subscription } from 'rxjs';
import { INVENTARIO_UI } from '@core/constants';
import { CrearOrdenPickingRequest, UnidadResponse } from '@core/models';
import { PickingService, ProductoService, SessionService, UnidadService, WarehouseCacheService } from '@core/services';
import { bindDefaultUnit } from '@core/utils/default-unit';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { ContenedorPickerComponent } from '@shared/components/contenedor-picker/contenedor-picker.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';

const UI = INVENTARIO_UI.PICKING;
const FORM = INVENTARIO_UI.FORM;

function pickingLine(fb: NonNullableFormBuilder) {
  return fb.group({
    productoId: new FormControl<number | null>(null, Validators.required),
    unidadId: new FormControl<number | null>(null, Validators.required),
    cantidadSolicitada: new FormControl<number | null>(null, [Validators.required, Validators.min(0.0001)]),
    contenedorId: new FormControl<number | null>(null),
  });
}

type LineGroup = ReturnType<typeof pickingLine>;

@Component({
  selector: 'app-picking-form-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, ButtonModule, DialogModule, InputNumberModule, MessageModule, SelectModule, TextareaModule,
    ContenedorPickerComponent, ProductoPickerComponent,
  ],
  template: `
    <p-dialog [header]="ui.NEW_TITLE" [(visible)]="visible" [modal]="true" [closable]="!saving()" [draggable]="false"
      [style]="{ width: '72rem', maxWidth: '96vw' }">
      @if (!catalogoAvailable) {
        <p-message severity="warn" [text]="form_.NEEDS_CATALOGO" />
      } @else if (optionsError() || warehouses.bodegasFailed()) {
        <p-message severity="error" [text]="optionsError() ?? form_.LOAD_OPTIONS_ERROR" />
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()" id="picking-form" class="dialog-form">
          <div class="form-grid">
            <div class="form-field">
              <label for="pk-bodega">{{ form_.BODEGA }}</label>
              <p-select inputId="pk-bodega" formControlName="bodegaId" [options]="warehouses.bodegas()" optionLabel="nombre" optionValue="id"
                [placeholder]="form_.BODEGA_PLACEHOLDER" [loading]="warehouses.bodegasLoading() || loadingOptions()" [invalid]="invalid('bodegaId')"
                [emptyMessage]="form_.NO_BODEGAS" appendTo="body" />
              @if (invalid('bodegaId')) { <small class="field-error">{{ common.REQUIRED }}</small> }
            </div>
            <div class="form-field">
              <label for="pk-tipo">{{ ui.TYPE }}</label>
              <p-select inputId="pk-tipo" formControlName="tipoPicking" [options]="types" optionLabel="label" optionValue="value" appendTo="body" />
            </div>
            <div class="form-field">
              <label for="pk-reftipo">{{ ui.REFERENCE_TYPE }}</label>
              <p-select inputId="pk-reftipo" formControlName="tipoReferencia" [options]="referenceTypes" optionLabel="label" optionValue="value"
                [showClear]="true" [placeholder]="ui.REFERENCE_NONE" appendTo="body" />
            </div>
            @if (hasReference()) {
              <div class="form-field">
                <label for="pk-refid">{{ ui.REFERENCE_ID }}</label>
                <p-inputNumber inputId="pk-refid" formControlName="referenciaId" [min]="1" [useGrouping]="false" [invalid]="invalid('referenciaId')" />
                @if (invalid('referenciaId')) { <small class="field-error">{{ common.REQUIRED }}</small> }
              </div>
            }
          </div>
          <div class="form-field">
            <label for="pk-comentarios">{{ form_.COMMENTS }}</label>
            <textarea pTextarea id="pk-comentarios" formControlName="comentarios" rows="2" maxlength="2000"></textarea>
          </div>

          <div class="lines-header">
            <h2>{{ ui.LINES }}</h2>
            <p-button type="button" [label]="form_.ADD_LINE" icon="pi pi-plus" severity="secondary" size="small" (onClick)="addLine()" />
          </div>
          <small class="muted">{{ ui.CONTAINER_HINT }}</small>
          <div formArrayName="lineas" class="lines">
            @for (line of lines.controls; track line; let i = $index) {
              <div class="line" [formGroupName]="i">
                <div class="form-grid">
                  <div class="form-field">
                    <label [for]="'pk-prod-' + i">{{ form_.PRODUCT }}</label>
                    <app-producto-picker [inputId]="'pk-prod-' + i" formControlName="productoId" [invalid]="lineInvalid(i, 'productoId')" />
                  </div>
                  <div class="form-field">
                    <label [for]="'pk-uni-' + i">{{ form_.UNIT }}</label>
                    <p-select [inputId]="'pk-uni-' + i" formControlName="unidadId" [options]="unidades()" optionLabel="label" optionValue="id"
                      [placeholder]="form_.UNIT_PLACEHOLDER" [invalid]="lineInvalid(i, 'unidadId')" appendTo="body" />
                  </div>
                  <div class="form-field">
                    <label [for]="'pk-qty-' + i">{{ form_.QUANTITY }}</label>
                    <p-inputNumber [inputId]="'pk-qty-' + i" formControlName="cantidadSolicitada" [min]="0" [maxFractionDigits]="4"
                      [invalid]="lineInvalid(i, 'cantidadSolicitada')" />
                    @if (lineInvalid(i, 'cantidadSolicitada')) { <small class="field-error">{{ common.POSITIVE }}</small> }
                  </div>
                  <div class="form-field">
                    <label [for]="'pk-cont-' + i">{{ ui.CONTAINER_OPTIONAL }}</label>
                    <app-contenedor-picker [inputId]="'pk-cont-' + i" formControlName="contenedorId" [bodegaId]="bodegaId()"
                      [productoId]="line.controls.productoId.value" />
                  </div>
                  <div class="form-field line-remove">
                    <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true" [ariaLabel]="form_.REMOVE_LINE"
                      [disabled]="lines.length === 1" (onClick)="removeLine(i)" />
                  </div>
                </div>
              </div>
            }
          </div>
          @if (submitError()) { <p-message severity="error" [text]="submitError()!" /> }
        </form>
      }
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="visible.set(false)" />
        <p-button type="button" (onClick)="submit()" [label]="common.SAVE" icon="pi pi-check" [loading]="saving()"
          [disabled]="!catalogoAvailable || !!optionsError() || warehouses.bodegasFailed()" />
      </ng-template>
    </p-dialog>
  `,
  styleUrl: '../operacion-dialog.scss',
})
export class PickingFormDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly picking = inject(PickingService);
  private readonly unidadService = inject(UnidadService);
  private readonly productoService = inject(ProductoService);
  readonly warehouses = inject(WarehouseCacheService);

  readonly visible = model(false);
  readonly created = output<void>();

  readonly ui = UI;
  readonly form_ = FORM;
  readonly common = INVENTARIO_UI.COMMON;
  readonly types = [...UI.TYPES];
  readonly referenceTypes = Object.entries(INVENTARIO_UI.KARDEX.REFERENCE_LABELS).map(([value, label]) => ({ value, label }));
  readonly catalogoAvailable = inject(SessionService).canReadCatalog();

  readonly unidades = signal<(UnidadResponse & { label: string })[]>([]);
  readonly loadingOptions = signal(false);
  readonly optionsError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly bodegaId = signal<number | null>(null);
  readonly hasReference = signal(false);

  readonly form = this.fb.group({
    bodegaId: new FormControl<number | null>(null, Validators.required),
    tipoPicking: this.fb.control('GENERAL', Validators.required),
    tipoReferencia: new FormControl<string | null>(null),
    referenciaId: new FormControl<number | null>(null),
    comentarios: this.fb.control('', Validators.maxLength(2000)),
    lineas: this.fb.array<LineGroup>([]),
  });
  get lines(): FormArray<LineGroup> { return this.form.controls.lineas; }

  private readonly lineSubscriptions = new Map<LineGroup, Subscription>();
  private readonly submission = new IdempotentSubmission();

  constructor() {
    effect(() => { if (this.visible()) untracked(() => this.open()); });
    this.form.controls.bodegaId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      this.bodegaId.set(id);
      this.lines.controls.forEach(l => l.controls.contenedorId.setValue(null));
    });
    this.form.controls.tipoReferencia.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(type => {
      this.hasReference.set(type != null);
      const id = this.form.controls.referenciaId;
      id.setValidators(type != null ? [Validators.required, Validators.min(1)] : []);
      if (type == null) id.setValue(null);
      id.updateValueAndValidity({ emitEvent: false });
    });
  }

  addLine(): void {
    const group = pickingLine(this.fb);
    this.lines.push(group);
    this.lineSubscriptions.set(group, bindDefaultUnit(group.controls.productoId, group.controls.unidadId, this.productoService, this.destroyRef));
  }

  removeLine(index: number): void {
    if (this.lines.length <= 1) return;
    this.release(this.lines.at(index));
    this.lines.removeAt(index);
  }

  invalid(name: 'bodegaId' | 'referenciaId'): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  lineInvalid(index: number, name: 'productoId' | 'unidadId' | 'cantidadSolicitada'): boolean {
    const c = this.lines.at(index).controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  submit(): void {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const body = this.buildRequest();
    this.saving.set(true);
    this.submitError.set(null);
    this.picking.crear(body, this.submission.keyFor(body)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.visible.set(false);
        this.created.emit();
      },
      error: err => {
        this.saving.set(false);
        this.submitError.set(inventarioErrorMessage(err, UI.CREATE_ERROR));
      },
    });
  }

  private release(group: LineGroup): void {
    this.lineSubscriptions.get(group)?.unsubscribe();
    this.lineSubscriptions.delete(group);
  }

  private buildRequest(): CrearOrdenPickingRequest {
    const v = this.form.getRawValue();
    return {
      bodegaId: v.bodegaId!,
      tipoPicking: v.tipoPicking,
      tipoReferencia: v.tipoReferencia ?? undefined,
      referenciaId: v.tipoReferencia ? v.referenciaId ?? undefined : undefined,
      comentarios: v.comentarios.trim() || undefined,
      lineas: v.lineas.map(l => ({
        productoId: l.productoId!,
        unidadId: l.unidadId!,
        cantidadSolicitada: l.cantidadSolicitada!,
        contenedorId: l.contenedorId ?? undefined,
      })),
    };
  }

  private open(): void {
    this.form.reset({ tipoPicking: 'GENERAL' });
    this.lines.controls.forEach(g => this.release(g));
    this.lines.clear();
    this.addLine();
    this.bodegaId.set(null);
    this.hasReference.set(false);
    this.submitError.set(null);
    this.optionsError.set(null);
    this.submission.reset();
    if (!this.catalogoAvailable) return;
    this.warehouses.loadBodegas();
    this.loadingOptions.set(true);
    this.unidadService.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: unidades => {
        this.unidades.set(unidades.map(u => ({ ...u, label: `${u.codigo} · ${u.nombre}` })));
        this.loadingOptions.set(false);
      },
      error: err => {
        this.loadingOptions.set(false);
        this.optionsError.set(inventarioErrorMessage(err, FORM.LOAD_OPTIONS_ERROR));
      },
    });
  }
}
