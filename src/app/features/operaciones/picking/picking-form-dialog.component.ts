import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, effect, inject, model, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { Observable, Subscription, map } from 'rxjs';
import { INVENTARIO_UI, FORM_UI, REFERENCE_UI } from '@core/constants';
import { CrearOrdenPickingRequest, UnidadResponse } from '@core/models';
import {
  PickingService, ProductoService, SessionService, TerceroCacheService, TransferenciaService, UnidadService, VentaService,
  WarehouseCacheService,
} from '@core/services';
import { bindDefaultUnit } from '@core/utils/default-unit';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { ContenedorPickerComponent } from '@shared/components/contenedor-picker/contenedor-picker.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { AvailableStockComponent } from '@shared/components/available-stock/available-stock.component';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { CATALOGO_UI } from '@core/constants/catalogo.constants';
import { ProductStockService } from '@core/services/product-stock.service';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';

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

interface ReferenceDocument {
  id: number;
  bodegaId: number;
  label: string;
  partyId: number | null;
}

@Component({
  selector: 'app-picking-form-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormFieldComponent, FormSectionComponent, 
    ReactiveFormsModule, ButtonModule, DialogModule, InputNumberModule, MessageModule, SelectModule, TextareaModule,
    ContenedorPickerComponent, ProductoPickerComponent, AvailableStockComponent,
  ],
  styles: `
    @media (max-width: 40rem) { .form-line .form-grid { grid-template-columns: 1fr; } }
  `,
  template: `
    <p-dialog [header]="ui.NEW_TITLE" [(visible)]="visible" [modal]="true" [closable]="!saving()" [draggable]="false"
      styleClass="dialog-xl">
      @if (!catalogoAvailable) {
        <p-message severity="warn" [text]="form_.NEEDS_CATALOGO" />
      } @else if (optionsError() || warehouses.bodegasFailed()) {
        <p-message severity="error" [text]="optionsError() ?? form_.LOAD_OPTIONS_ERROR" />
        <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" size="small" (onClick)="loadOptions()" />
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()" id="picking-form" class="form" novalidate>
          @if (submitError()) { <p-message class="form-alert" severity="error" [text]="submitError()!" /> }
          <app-form-section heading="Datos de la orden">
            <div class="form-grid form-grid--3">
              <app-form-field [label]="form_.BODEGA" for="pk-bodega" [error]="errors.of('bodegaId')" [control]="form.controls.bodegaId">
                <p-select inputId="pk-bodega" formControlName="bodegaId" [options]="warehouses.bodegaOptions()" optionLabel="label" optionValue="id"
                  [filter]="true" filterBy="label"
                  [placeholder]="form_.BODEGA_PLACEHOLDER" [loading]="warehouses.bodegasLoading() || loadingOptions()" [emptyMessage]="form_.NO_BODEGAS" appendTo="body" />
              </app-form-field>
              <app-form-field [label]="ui.TYPE" for="pk-tipo" [error]="errors.of('tipoPicking')">
                <p-select inputId="pk-tipo" formControlName="tipoPicking" [options]="types" optionLabel="label" optionValue="value" appendTo="body" />
              </app-form-field>
              <app-form-field [label]="ui.REFERENCE_TYPE" for="pk-reftipo" [error]="errors.of('tipoReferencia')">
                <p-select inputId="pk-reftipo" formControlName="tipoReferencia" [options]="referenceTypes" optionLabel="label" optionValue="value"
                  [showClear]="true" [placeholder]="ui.REFERENCE_NONE" appendTo="body" />
              </app-form-field>
              @if (referenceType(); as type) {
                <app-form-field [label]="ui.REFERENCE_DOCUMENT" for="pk-refid" [error]="errors.of('referenciaId')" [control]="form.controls.referenciaId">
                  @if (documentsError()) {
                    <p-message severity="error" [text]="ui.REFERENCE_LOAD_ERROR" />
                    <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" size="small"
                      (onClick)="loadDocuments(type)" />
                  } @else {
                    <p-select inputId="pk-refid" formControlName="referenciaId" [options]="documentOptions()" optionLabel="label" optionValue="id"
                      [filter]="true" filterBy="label" [placeholder]="ui.REFERENCE_DOCUMENT_PLACEHOLDER" [loading]="documentsLoading()"
                      [emptyMessage]="ui.REFERENCE_DOCUMENT_EMPTY" appendTo="body" />
                  }
                </app-form-field>
              }
              <app-form-field class="span-full" [label]="form_.COMMENTS" for="pk-comentarios" [error]="errors.of('comentarios')" [control]="form.controls.comentarios">
                <textarea pTextarea id="pk-comentarios" formControlName="comentarios" rows="2" maxlength="2000"></textarea>
              </app-form-field>
            </div>
          </app-form-section>

          <app-form-section [heading]="ui.LINES" [description]="ui.CONTAINER_HINT">
            <p-button sectionActions type="button" [label]="form_.ADD_LINE" icon="pi pi-plus" severity="secondary" size="small" (onClick)="addLine()" />
            <div formArrayName="lineas" class="form-lines">
              @for (line of lines.controls; track line; let i = $index) {
              <div class="form-line" [formGroupName]="i">
                <div class="form-line-header">
                  <strong>{{ formUi.LINE(i + 1) }}</strong>
                  <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true"
                    [ariaLabel]="form_.REMOVE_LINE" [disabled]="lines.length === 1" (onClick)="removeLine(i)" />
                </div>
                <div class="form-grid form-grid--4">
                  <app-form-field [label]="form_.PRODUCT" [for]="'pk-prod-' + i" [error]="errors.of('lineas.' + i + '.productoId')" [control]="line.controls.productoId" [messages]="stockMessages()">
                    <app-producto-picker [inputId]="'pk-prod-' + i" formControlName="productoId" [stock]="stockSource()"
                      [removeLabel]="lines.length > 1 ? stockUi.REMOVE_LINE : stockUi.REMOVE_PRODUCT" (remove)="dropLine(i)"
                      (availabilityChange)="checkStock()" />
                  </app-form-field>
                  <app-form-field [label]="form_.UNIT" [for]="'pk-uni-' + i" [error]="errors.of('lineas.' + i + '.unidadId')" [control]="line.controls.unidadId">
                    <p-select [inputId]="'pk-uni-' + i" formControlName="unidadId" [options]="unidades()" optionLabel="label" optionValue="id"
                      [placeholder]="form_.UNIT_PLACEHOLDER" appendTo="body" />
                  </app-form-field>
                  <div>
                    <app-form-field [label]="form_.QUANTITY" [for]="'pk-qty-' + i" [error]="errors.of('lineas.' + i + '.cantidadSolicitada')" [control]="line.controls.cantidadSolicitada" [messages]="{ required: common.POSITIVE, min: common.POSITIVE }">
                      <p-inputNumber [inputId]="'pk-qty-' + i" formControlName="cantidadSolicitada" [min]="0" [maxFractionDigits]="4" />
                    </app-form-field>
                    @if (!line.controls.productoId.hasError('sinExistencias')) {
                      <app-available-stock [productId]="line.controls.productoId.value" [warehouseId]="bodegaId()"
                        [unitId]="line.controls.unidadId.value" [unitLabel]="unitName(line.controls.unidadId.value)"
                        [requested]="line.controls.cantidadSolicitada.value" />
                    }
                  </div>
                  <app-form-field [label]="ui.CONTAINER_OPTIONAL" [for]="'pk-cont-' + i" [error]="errors.of('lineas.' + i + '.contenedorId')">
                    <app-contenedor-picker [inputId]="'pk-cont-' + i" formControlName="contenedorId" [bodegaId]="bodegaId()" purpose="picking"
                      [productoId]="line.controls.productoId.value" />
                  </app-form-field>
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
export class PickingFormDialogComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  readonly formUi = FORM_UI;
  private readonly injector = inject(Injector);
  private readonly session = inject(SessionService);
  private readonly ventas = inject(VentaService);
  private readonly transferencias = inject(TransferenciaService);
  private readonly terceros = inject(TerceroCacheService);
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
  // Only documents that can be picked from a list are offered; nobody types an identifier.
  readonly referenceTypes = (this.session.can('ventas.venta.consultar') ? ['VENTA', 'TRANSFERENCIA'] : ['TRANSFERENCIA'])
    .map(value => ({ value, label: REFERENCE_UI.DOCUMENT_LABELS[value] }));
  readonly catalogoAvailable = this.session.can('catalogo.producto.consultar');

  readonly unidades = signal<(UnidadResponse & { label: string })[]>([]);
  readonly loadingOptions = signal(false);
  readonly optionsError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly bodegaId = signal<number | null>(null);
  private readonly productStock = inject(ProductStockService);
  readonly stockUi = CATALOGO_UI.PICKER.STOCK;
  readonly stockMessages = computed(() => ({ sinExistencias: this.stockUi.FIELD(this.stockSource().warehouseName) }));
  readonly missingStock = signal(false);
  readonly stockSource = computed(() => {
    const id = this.bodegaId();
    return this.productStock.forInventory(id, this.warehouses.bodegas().find(b => b.id === id)?.nombre ?? '');
  });
  readonly referenceType = signal<string | null>(null);
  readonly documentsLoading = signal(false);
  readonly documentsError = signal(false);
  private readonly documents = signal<ReferenceDocument[]>([]);
  readonly documentOptions = computed(() => this.documents()
    .filter(d => this.bodegaId() === null || d.bodegaId === this.bodegaId())
    .map(d => {
      const party = d.partyId === null ? null : this.terceros.state(d.partyId);
      return { id: d.id, label: party?.status === 'ready' ? `${d.label} · ${party.value.nombre}` : d.label };
    }));

  readonly form = this.fb.group({
    bodegaId: new FormControl<number | null>(null, Validators.required),
    tipoPicking: this.fb.control('GENERAL', Validators.required),
    tipoReferencia: new FormControl<string | null>(null),
    referenciaId: new FormControl<number | null>(null),
    comentarios: this.fb.control('', Validators.maxLength(2000)),
    lineas: this.fb.array<LineGroup>([]),
  });
  get lines(): FormArray<LineGroup> { return this.form.controls.lineas; }

  readonly errors = serverFieldErrors([this.form]);
  private readonly lineSubscriptions = new Map<LineGroup, Subscription>();
  private readonly submission = new IdempotentSubmission();

  unitName(id: number | null): string {
    return this.unidades().find(u => u.id === id)?.nombre ?? '';
  }

  constructor() {
    effect(() => { if (this.visible()) untracked(() => this.open()); });
    this.form.controls.bodegaId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(id => {
      this.bodegaId.set(id);
      this.lines.controls.forEach(l => l.controls.contenedorId.setValue(null));
    });
    this.form.controls.tipoReferencia.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(type => {
      this.referenceType.set(type);
      this.documents.set([]);
      this.form.controls.referenciaId.setValue(null);
      if (type != null) this.loadDocuments(type);
      const id = this.form.controls.referenciaId;
      id.setValidators(type != null ? [Validators.required, Validators.min(1)] : []);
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

  submit(): void {
    if (this.saving()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      focusFirstError(this.injector);
      return;
    }
    const body = this.buildRequest();
    this.saving.set(true);
    this.submitError.set(null);
    this.errors.clear();
    this.picking.crear(body, this.submission.keyFor(body)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.visible.set(false);
        this.created.emit();
      },
      error: err => {
        this.saving.set(false);
        this.submitError.set(inventarioErrorMessage(err, UI.CREATE_ERROR));
        if (this.errors.show(err)) focusFirstError(this.injector);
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
    this.missingStock.set(false);
    this.bodegaId.set(null);
    this.referenceType.set(null);
    this.submitError.set(null);
    this.optionsError.set(null);
    this.submission.reset();
    if (this.catalogoAvailable) this.loadOptions();
  }

  loadOptions(): void {
    this.optionsError.set(null);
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

  loadDocuments(type: string): void {
    this.documentsLoading.set(true);
    this.documentsError.set(false);
    const request$: Observable<ReferenceDocument[]> = type === 'VENTA'
      ? this.ventas.listar({ estado: 'CONFIRMADA', tamano: 100 }).pipe(map(page => page.contenido.map(v => (
        { id: v.id, bodegaId: v.bodegaId, label: v.numero, partyId: v.clienteId }))))
      : this.transferencias.listar(0, 100).pipe(map(page => page.contenido.map(t => (
        { id: t.id, bodegaId: t.bodegaOrigenId, label: `${t.numeroTransferencia} · ${t.bodegaOrigenCodigo} → ${t.bodegaDestinoCodigo}`, partyId: null }))));
    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: documents => {
        if (this.referenceType() !== type) return;
        this.documents.set(documents);
        this.terceros.ensure(documents.flatMap(d => d.partyId === null ? [] : [d.partyId]));
        this.documentsLoading.set(false);
      },
      error: () => {
        this.documentsError.set(true);
        this.documentsLoading.set(false);
      },
    });
  }
}
