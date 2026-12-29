import { ChangeDetectionStrategy, Component, DestroyRef, Injector, effect, inject, input, model, output, signal, computed, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormArray, FormControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { Subscription } from 'rxjs';
import { INVENTARIO_UI, FORM_UI, } from '@core/constants';
import {
  BodegaResponse, ContenedorStockResponse, CrearTransferenciaRequest, TransferenciaLineaResponse, TransferenciaResponse, UnidadResponse,
} from '@core/models';
import { AvailableStockComponent } from '@shared/components/available-stock/available-stock.component';
import { ProductoService, SessionService, TransferenciaService, UnidadService, ScopeOptionsService, WarehouseCacheService } from '@core/services';
import { warehouseOptions } from '@core/utils/warehouse-branch';
import { bindDefaultUnit } from '@core/utils/default-unit';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { ContenedorPickerComponent } from '@shared/components/contenedor-picker/contenedor-picker.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { CATALOGO_UI } from '@core/constants/catalogo.constants';
import { ProductStockService } from '@core/services/product-stock.service';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';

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
  imports: [FormFieldComponent, FormSectionComponent, 
    ReactiveFormsModule, ButtonModule, DialogModule, InputNumberModule, MessageModule, SelectModule, TextareaModule,
    ContenedorPickerComponent, ProductoPickerComponent, AvailableStockComponent,
  ],
  template: `
    <p-dialog [header]="editing() ? ui.EDIT_TITLE(editing()!.numeroTransferencia) : ui.NEW_TITLE" [(visible)]="visible" [modal]="true" [closable]="!saving()" [draggable]="false"
      styleClass="dialog-xl">
      @if (!catalogoAvailable) {
        <p-message severity="warn" [text]="form_.NEEDS_CATALOGO" />
      } @else if (optionsError() || warehouses.bodegasFailed()) {
        <p-message severity="error" [text]="optionsError() ?? form_.LOAD_OPTIONS_ERROR" />
        <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" size="small" (onClick)="loadOptions()" />
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()" id="transferencia-form" class="form" novalidate>
          @if (submitError()) { <p-message class="form-alert" severity="error" [text]="submitError()!" /> }
          @if (editing()) { <p-message class="form-alert" severity="info" [text]="ui.EDIT_HINT" /> }
          <app-form-section heading="Datos de la transferencia">
            <div class="form-grid form-grid--3">
              <app-form-field [label]="ui.ORIGIN" for="tr-origen" [error]="errors.of('bodegaOrigenId')" [control]="form.controls.bodegaOrigenId">
                <p-select inputId="tr-origen" formControlName="bodegaOrigenId" [options]="warehouses.bodegaOptions()" [filter]="true" filterBy="label" optionLabel="label" optionValue="id"
                  [placeholder]="form_.BODEGA_PLACEHOLDER" [loading]="warehouses.bodegasLoading() || loadingOptions()" [emptyMessage]="form_.NO_BODEGAS" appendTo="body" />
              </app-form-field>
              <app-form-field [label]="ui.DESTINATION" for="tr-destino" [control]="form.controls.bodegaDestinoId" [error]="sameBodega() ? ui.SAME_BODEGA : errors.of('bodegaDestinoId')">
                <p-select inputId="tr-destino" formControlName="bodegaDestinoId" [options]="destinationOptions()" [filter]="true" filterBy="label" optionLabel="label" optionValue="id"
                  [placeholder]="form_.BODEGA_PLACEHOLDER" [loading]="loadingDestinations()" [emptyMessage]="form_.NO_BODEGAS" appendTo="body" />
              </app-form-field>
              <app-form-field [label]="ui.TYPE" for="tr-tipo" [error]="errors.of('tipoTransferencia')" [hint]="ui.TYPE_CHANGE_NOTE">
                <p-select inputId="tr-tipo" formControlName="tipoTransferencia" [options]="types" optionLabel="label" optionValue="value" appendTo="body" />
              </app-form-field>
              <app-form-field class="span-full" [label]="form_.COMMENTS" for="tr-comentarios" [error]="errors.of('comentarios')" [control]="form.controls.comentarios">
                <textarea pTextarea id="tr-comentarios" formControlName="comentarios" rows="2" maxlength="2000"></textarea>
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
                  @if (byContainer()) {
                    <app-form-field [label]="form_.CONTAINER" [for]="'tr-cont-' + i" [error]="errors.of('lineas.' + i + '.contenedorId')" [control]="line.controls.contenedorId">
                      <app-contenedor-picker [inputId]="'tr-cont-' + i" formControlName="contenedorId" [bodegaId]="originId()" purpose="transfer" (picked)="onPicked(line, $event)" />
                    </app-form-field>
                  } @else {
                    <app-form-field [label]="form_.PRODUCT" [for]="'tr-prod-' + i" [error]="errors.of('lineas.' + i + '.productoId')" [control]="line.controls.productoId" [messages]="stockMessages()">
                      <app-producto-picker [inputId]="'tr-prod-' + i" formControlName="productoId" [stock]="stockSource()"
                      [removeLabel]="lines.length > 1 ? stockUi.REMOVE_LINE : stockUi.REMOVE_PRODUCT" (remove)="dropLine(i)"
                      (availabilityChange)="checkStock()" />
                    </app-form-field>
                    <app-form-field [label]="form_.UNIT" [for]="'tr-uni-' + i" [error]="errors.of('lineas.' + i + '.unidadId')" [control]="line.controls.unidadId">
                      <p-select [inputId]="'tr-uni-' + i" formControlName="unidadId" [options]="unidades()" optionLabel="label" optionValue="id"
                        [placeholder]="form_.UNIT_PLACEHOLDER" appendTo="body" />
                    </app-form-field>
                  }
                  <div>
                    <app-form-field [label]="form_.QUANTITY" [for]="'tr-qty-' + i" [error]="errors.of('lineas.' + i + '.cantidadSolicitada')" [control]="line.controls.cantidadSolicitada" [messages]="{ required: common.POSITIVE, min: common.POSITIVE }">
                      <p-inputNumber [inputId]="'tr-qty-' + i" formControlName="cantidadSolicitada" [min]="0" [maxFractionDigits]="4" />
                    </app-form-field>
                    @if (!byContainer() && !line.controls.productoId.hasError('sinExistencias')) {
                      <app-available-stock [productId]="line.controls.productoId.value" [warehouseId]="originId()"
                        [unitId]="line.controls.unidadId.value" [unitLabel]="unitName(line.controls.unidadId.value)"
                        [requested]="line.controls.cantidadSolicitada.value" />
                    }
                  </div>
                </div>
              </div>
              }
            </div>
          </app-form-section>
        </form>
      }
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" [disabled]="saving()" (onClick)="visible.set(false)" />
        <p-button type="button" (onClick)="submit()" [label]="common.SAVE" icon="pi pi-check" [loading]="saving()"
          [disabled]="!catalogoAvailable || !!optionsError() || warehouses.bodegasFailed() || missingStock()" />
      </ng-template>
    </p-dialog>
  `,
})
export class TransferenciaFormDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  readonly formUi = FORM_UI;
  private readonly injector = inject(Injector);
  private readonly transferencias = inject(TransferenciaService);
  private readonly submission = new IdempotentSubmission();
  private readonly unidadService = inject(UnidadService);
  private readonly productoService = inject(ProductoService);
  readonly warehouses = inject(WarehouseCacheService);
  private readonly scopeOptions = inject(ScopeOptionsService);
  private readonly destinations = signal<BodegaResponse[]>([]);
  readonly loadingDestinations = signal(false);
  readonly destinationOptions = computed(() => warehouseOptions(this.destinations()));

  readonly visible = model(false);
  /** A draft to edit; null creates a new transfer. */
  readonly editing = input<TransferenciaResponse | null>(null);
  readonly updated = output<TransferenciaResponse>();
  readonly created = output<void>();

  readonly ui = UI;
  readonly form_ = FORM;
  readonly common = INVENTARIO_UI.COMMON;
  readonly types = [...UI.TYPES];
  readonly catalogoAvailable = inject(SessionService).can('catalogo.producto.consultar');

  readonly unidades = signal<(UnidadResponse & { label: string })[]>([]);
  readonly loadingOptions = signal(false);
  readonly optionsError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly originId = signal<number | null>(null);
  private readonly productStock = inject(ProductStockService);
  readonly stockUi = CATALOGO_UI.PICKER.STOCK;
  readonly stockMessages = computed(() => ({ sinExistencias: this.stockUi.FIELD(this.stockSource().warehouseName) }));
  readonly missingStock = signal(false);
  readonly stockSource = computed(() => {
    const id = this.originId();
    return this.productStock.forInventory(id, this.warehouses.bodegas().find(b => b.id === id)?.nombre ?? '');
  });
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

  readonly errors = serverFieldErrors([this.form]);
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

  unitName(id: number | null): string {
    return this.unidades().find(u => u.id === id)?.nombre ?? '';
  }

  addLine(values?: TransferenciaLineaResponse): void {
    const group = transferLine(this.fb);
    if (values) {
      group.patchValue({
        productoId: values.productoId, unidadId: values.unidadId, contenedorId: values.contenedorId ?? null,
        cantidadSolicitada: values.cantidadSolicitada,
      });
    }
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
    this.checkStock();
  }

  dropLine(index: number): void {
    if (this.lines.length > 1) { this.removeLine(index); return; }
    this.lines.at(index).controls.productoId.reset(null);
    this.checkStock();
  }

  checkStock(): void {
    this.missingStock.set(this.lines.controls.some(line => line.controls.productoId.hasError('sinExistencias')));
  }

  onPicked(line: LineGroup, container: ContenedorStockResponse | null): void {
    line.controls.productoId.setValue(container?.productoId ?? null, { emitEvent: false });
    line.controls.unidadId.setValue(container?.unidadId ?? null, { emitEvent: false });
    line.controls.cantidadSolicitada.setValue(container?.cantidadDisponible ?? container?.stockCantidad ?? null);
  }

  submit(): void {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    this.saving.set(true);
    this.submitError.set(null);
    this.errors.clear();
    const body = this.buildRequest();
    const editing = this.editing();
    const request = editing
      ? this.transferencias.reemplazarLineas(editing.id, body.lineas)
      : this.transferencias.crear(body, this.submission.keyFor(body));
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: transfer => {
        this.saving.set(false);
        this.visible.set(false);
        if (editing) this.updated.emit(transfer);
        else this.created.emit();
      },
      error: err => {
        this.saving.set(false);
        this.submitError.set(inventarioErrorMessage(err, UI.CREATE_ERROR));
        if (this.errors.show(err)) focusFirstError(this.injector);
      },
    });
  }

  // Silent patch: the listeners of origin and type would empty the lines being loaded.
  private fill(transfer: TransferenciaResponse | null): void {
    if (!transfer) {
      this.form.enable({ emitEvent: false });
      return;
    }
    this.form.patchValue({
      bodegaOrigenId: transfer.bodegaOrigenId,
      bodegaDestinoId: transfer.bodegaDestinoId,
      tipoTransferencia: transfer.tipoTransferencia,
      comentarios: transfer.comentarios ?? '',
    }, { emitEvent: false });
    for (const control of ['bodegaOrigenId', 'bodegaDestinoId', 'tipoTransferencia', 'comentarios'] as const) {
      this.form.controls[control].disable({ emitEvent: false });
    }
    this.originId.set(transfer.bodegaOrigenId);
    this.byContainer.set(transfer.tipoTransferencia === 'POR_CONTENEDOR');
    this.lines.controls.forEach(g => this.release(g));
    this.lines.clear();
    transfer.lineas.forEach(line => this.addLine(line));
  }

  private resetLines(): void {
    this.lines.controls.forEach(g => this.release(g));
    this.lines.clear();
    this.addLine();
    this.missingStock.set(false);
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
    this.fill(this.editing());
    this.submitError.set(null);
    this.optionsError.set(null);
    if (this.catalogoAvailable) this.loadOptions();
  }

  loadOptions(): void {
    this.optionsError.set(null);
    this.warehouses.loadBodegas(this.warehouses.bodegasFailed());
    this.loadingDestinations.set(true);
    this.scopeOptions.transferDestinations().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => { this.destinations.set(list); this.loadingDestinations.set(false); },
      error: err => {
        this.loadingDestinations.set(false);
        this.optionsError.set(inventarioErrorMessage(err, FORM.LOAD_OPTIONS_ERROR));
      },
    });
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
