import { ChangeDetectionStrategy, Component, DestroyRef, effect, inject, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormArray, FormControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { Subscription } from 'rxjs';
import { INVENTARIO_UI } from '@core/constants';
import { ContenedorStockResponse, CrearTransferenciaRequest, UnidadResponse } from '@core/models';
import { ProductoService, SessionService, TransferenciaService, UnidadService, WarehouseCacheService } from '@core/services';
import { bindDefaultUnit } from '@core/utils/default-unit';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { ContenedorPickerComponent } from '@shared/components/contenedor-picker/contenedor-picker.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';

const UI = INVENTARIO_UI.TRANSFERENCIAS;
const FORM = INVENTARIO_UI.FORM;

function transferLine(fb: NonNullableFormBuilder) {
  return fb.group({
    productoId: new FormControl<number | null>(null, Validators.required),
    unidadId: new FormControl<number | null>(null, Validators.required),
    contenedorId: new FormControl<number | null>(null),
    cantidadSolicitada: new FormControl<number | null>(null, [Validators.required, Validators.min(0.0001)]),
  });
}

type LineGroup = ReturnType<typeof transferLine>;

const differentBodegas = (group: AbstractControl): ValidationErrors | null => {
  const origin = group.get('bodegaOrigenId')?.value;
  const destination = group.get('bodegaDestinoId')?.value;
  return origin != null && origin === destination ? { sameBodega: true } : null;
};

@Component({
  selector: 'app-transferencia-form-dialog',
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
        <form [formGroup]="form" (ngSubmit)="submit()" id="transferencia-form" class="dialog-form">
          <div class="form-grid">
            <div class="form-field">
              <label for="tr-origen">{{ ui.ORIGIN }}</label>
              <p-select inputId="tr-origen" formControlName="bodegaOrigenId" [options]="warehouses.bodegas()" optionLabel="nombre" optionValue="id"
                [placeholder]="form_.BODEGA_PLACEHOLDER" [loading]="warehouses.bodegasLoading() || loadingOptions()" [invalid]="invalid('bodegaOrigenId')"
                [emptyMessage]="form_.NO_BODEGAS" appendTo="body" />
              @if (invalid('bodegaOrigenId')) { <small class="field-error">{{ common.REQUIRED }}</small> }
            </div>
            <div class="form-field">
              <label for="tr-destino">{{ ui.DESTINATION }}</label>
              <p-select inputId="tr-destino" formControlName="bodegaDestinoId" [options]="warehouses.bodegas()" optionLabel="nombre" optionValue="id"
                [placeholder]="form_.BODEGA_PLACEHOLDER" [loading]="warehouses.bodegasLoading()" [invalid]="invalid('bodegaDestinoId') || sameBodega()"
                [emptyMessage]="form_.NO_BODEGAS" appendTo="body" />
              @if (invalid('bodegaDestinoId')) { <small class="field-error">{{ common.REQUIRED }}</small> }
              @if (sameBodega()) { <small class="field-error" role="alert">{{ ui.SAME_BODEGA }}</small> }
            </div>
            <div class="form-field">
              <label for="tr-tipo">{{ ui.TYPE }}</label>
              <p-select inputId="tr-tipo" formControlName="tipoTransferencia" [options]="types" optionLabel="label" optionValue="value" appendTo="body" />
            </div>
          </div>
          <div class="form-field">
            <label for="tr-comentarios">{{ form_.COMMENTS }}</label>
            <textarea pTextarea id="tr-comentarios" formControlName="comentarios" rows="2" maxlength="2000"></textarea>
          </div>

          <div class="lines-header">
            <h2>{{ ui.LINES }}</h2>
            <p-button type="button" [label]="form_.ADD_LINE" icon="pi pi-plus" severity="secondary" size="small" (onClick)="addLine()" />
          </div>
          <small class="muted">{{ ui.TYPE_CHANGE_NOTE }}</small>
          <div formArrayName="lineas" class="lines">
            @for (line of lines.controls; track line; let i = $index) {
              <div class="line" [formGroupName]="i">
                <div class="form-grid">
                  @if (byContainer()) {
                    <div class="form-field">
                      <label [for]="'tr-cont-' + i">{{ form_.CONTAINER }}</label>
                      <app-contenedor-picker [inputId]="'tr-cont-' + i" formControlName="contenedorId" [bodegaId]="originId()"
                        [invalid]="lineInvalid(i, 'contenedorId')" (picked)="onPicked(line, $event)" />
                    </div>
                  } @else {
                    <div class="form-field">
                      <label [for]="'tr-prod-' + i">{{ form_.PRODUCT }}</label>
                      <app-producto-picker [inputId]="'tr-prod-' + i" formControlName="productoId" [invalid]="lineInvalid(i, 'productoId')" />
                    </div>
                    <div class="form-field">
                      <label [for]="'tr-uni-' + i">{{ form_.UNIT }}</label>
                      <p-select [inputId]="'tr-uni-' + i" formControlName="unidadId" [options]="unidades()" optionLabel="label" optionValue="id"
                        [placeholder]="form_.UNIT_PLACEHOLDER" [invalid]="lineInvalid(i, 'unidadId')" appendTo="body" />
                    </div>
                  }
                  <div class="form-field">
                    <label [for]="'tr-qty-' + i">{{ form_.QUANTITY }}</label>
                    <p-inputNumber [inputId]="'tr-qty-' + i" formControlName="cantidadSolicitada" [min]="0" [maxFractionDigits]="4"
                      [invalid]="lineInvalid(i, 'cantidadSolicitada')" />
                    @if (lineInvalid(i, 'cantidadSolicitada')) { <small class="field-error">{{ common.POSITIVE }}</small> }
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
export class TransferenciaFormDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly transferencias = inject(TransferenciaService);
  private readonly submission = new IdempotentSubmission();
  private readonly unidadService = inject(UnidadService);
  private readonly productoService = inject(ProductoService);
  readonly warehouses = inject(WarehouseCacheService);

  readonly visible = model(false);
  readonly created = output<void>();

  readonly ui = UI;
  readonly form_ = FORM;
  readonly common = INVENTARIO_UI.COMMON;
  readonly types = [...UI.TYPES];
  readonly catalogoAvailable = inject(SessionService).canReadCatalog();

  readonly unidades = signal<(UnidadResponse & { label: string })[]>([]);
  readonly loadingOptions = signal(false);
  readonly optionsError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly originId = signal<number | null>(null);
  readonly byContainer = signal(false);
  readonly sameBodega = signal(false);

  readonly form = this.fb.group({
    bodegaOrigenId: new FormControl<number | null>(null, Validators.required),
    bodegaDestinoId: new FormControl<number | null>(null, Validators.required),
    tipoTransferencia: this.fb.control('POR_PRODUCTO', Validators.required),
    comentarios: this.fb.control('', Validators.maxLength(2000)),
    lineas: this.fb.array<LineGroup>([]),
  }, { validators: differentBodegas });
  get lines(): FormArray<LineGroup> { return this.form.controls.lineas; }

  private readonly lineSubscriptions = new Map<LineGroup, Subscription>();

  constructor() {
    effect(() => { if (this.visible()) untracked(() => this.open()); });
    this.form.controls.bodegaOrigenId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      this.originId.set(id);
      this.resetLines();
    });
    this.form.controls.tipoTransferencia.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(type => {
      this.byContainer.set(type === 'POR_CONTENEDOR');
      this.resetLines();
    });
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.sameBodega.set(this.form.hasError('sameBodega')));
  }

  addLine(): void {
    const group = transferLine(this.fb);
    const container = group.controls.contenedorId;
    container.setValidators(this.byContainer() ? [Validators.required] : []);
    container.updateValueAndValidity({ emitEvent: false });
    this.lines.push(group);
    this.lineSubscriptions.set(group, bindDefaultUnit(group.controls.productoId, group.controls.unidadId, this.productoService, this.destroyRef));
  }

  removeLine(index: number): void {
    if (this.lines.length <= 1) return;
    this.release(this.lines.at(index));
    this.lines.removeAt(index);
  }

  onPicked(line: LineGroup, container: ContenedorStockResponse | null): void {
    line.controls.productoId.setValue(container?.productoId ?? null, { emitEvent: false });
    line.controls.unidadId.setValue(container?.unidadId ?? null, { emitEvent: false });
    line.controls.cantidadSolicitada.setValue(container?.stockCantidad ?? null);
  }

  invalid(name: 'bodegaOrigenId' | 'bodegaDestinoId'): boolean {
    const c = this.form.controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  lineInvalid(index: number, name: keyof LineGroup['controls']): boolean {
    const c = this.lines.at(index).controls[name];
    return c.invalid && (c.touched || c.dirty);
  }

  submit(): void {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.saving.set(true);
    this.submitError.set(null);
    const body = this.buildRequest();
    this.transferencias.crear(body, this.submission.keyFor(body)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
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

  private resetLines(): void {
    this.lines.controls.forEach(g => this.release(g));
    this.lines.clear();
    this.addLine();
  }

  private release(group: LineGroup): void {
    this.lineSubscriptions.get(group)?.unsubscribe();
    this.lineSubscriptions.delete(group);
  }

  private buildRequest(): CrearTransferenciaRequest {
    const v = this.form.getRawValue();
    return {
      bodegaOrigenId: v.bodegaOrigenId!,
      bodegaDestinoId: v.bodegaDestinoId!,
      tipoTransferencia: v.tipoTransferencia,
      comentarios: v.comentarios.trim() || undefined,
      lineas: v.lineas.map(l => ({
        productoId: l.productoId!,
        unidadId: l.unidadId!,
        cantidadSolicitada: l.cantidadSolicitada!,
        contenedorId: v.tipoTransferencia === 'POR_CONTENEDOR' ? l.contenedorId ?? undefined : undefined,
      })),
    };
  }

  private open(): void {
    this.submission.reset();
    this.form.reset({ tipoTransferencia: 'POR_PRODUCTO' });
    this.originId.set(null);
    this.byContainer.set(false);
    this.sameBodega.set(false);
    this.resetLines();
    this.submitError.set(null);
    this.optionsError.set(null);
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
