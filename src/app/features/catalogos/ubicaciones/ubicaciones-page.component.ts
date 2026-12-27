import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { CheckboxModule } from 'primeng/checkbox';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { UbicacionService, BodegaService, EtiquetaService, WarehouseCacheService } from '@core/services';
import { LabelPreviewDialogComponent } from '@shared/components/label-preview-dialog/label-preview-dialog.component';
import { LocationPathComponent } from '@shared/components/location-path/location-path.component';
import { PathSegment } from '@core/utils/location-path';
import { StructureNodePickerComponent } from '@shared/components/structure-node-picker/structure-node-picker.component';
import { ESTRUCTURA_UI, INVENTARIO_UI, LOCATION_TYPE_OPTIONS, UI_MESSAGES, ZONE_TYPE_OPTIONS, ALMACENES_UI } from '@core/constants';
import { UbicacionResponse, BodegaResponse, LabelSource, CrearUbicacionRequest, ActualizarUbicacionRequest } from '@core/models';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { warehouseOptions } from '@core/utils/warehouse-branch';

type UbicacionForm = FormGroup<{
  codigo: FormControl<string>;
  nombre: FormControl<string>;
  codigoBarras: FormControl<string>;
  tipoUbicacion: FormControl<string>;
  zona: FormControl<string>;
  subzona: FormControl<string>;
  pasillo: FormControl<string>;
  estante: FormControl<string>;
  nivel: FormControl<string>;
  posicion: FormControl<string>;
  tipoZona: FormControl<string>;
  ambiente: FormControl<string>;
  anchoCm: FormControl<number | null>;
  altoCm: FormControl<number | null>;
  profundidadCm: FormControl<number | null>;
  volumenMaximoM3: FormControl<number | null>;
  pesoMaximoKg: FormControl<number | null>;
  permitePicking: FormControl<boolean>;
  permiteReserva: FormControl<boolean>;
  permiteCuarentena: FormControl<boolean>;
  nodoId: FormControl<number | null>;
}>;

type UbicacionRow = UbicacionResponse & {
  codigoBarrasLabel: string;
  ruta: readonly PathSegment[];
  tipoUbicacionLabel: string;
};

@Component({
  selector: 'app-ubicaciones-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [FormFieldComponent, FormSectionComponent, 
    ReactiveFormsModule, TableModule, SelectModule, ButtonModule, ConfirmDialogModule,
    DialogModule, InputTextModule, ProgressSpinnerModule, MessageModule, ToastModule, TooltipModule,
    InputNumberModule, CheckboxModule, LocationPathComponent, LabelPreviewDialogComponent, StructureNodePickerComponent,
  ],
  template: `
    <p-toast />
    <p-confirmDialog />

    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button
        [label]="ui.NEW"
        icon="pi pi-plus"
        (onClick)="abrirDialogo()"
        [disabled]="!bodegaControl.value"
      />
    </div>

    <div class="page-toolbar">
      <p-select
        [options]="bodegaOptions()"
        [formControl]="bodegaControl"
        optionLabel="label"
        [filter]="true"
        filterBy="label"
        optionValue="id"
        [placeholder]="ui.SELECT_BODEGA"
        [ariaLabel]="ui.SELECT_BODEGA"
      />
    </div>

    @if (error()) {
      <p-message severity="error" [text]="error()!" />
      <p-button type="button" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="cargar(bodegaControl.value!)" />
    } @else if (!bodegaControl.value) {
      <p-message severity="info" [text]="selectBodegaMessage" />
    } @else if (cargando()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="3" /></div>
    } @else {
      <div class="surface-panel">
        <p-table [value]="rows()" [rowHover]="true" styleClass="p-datatable-sm" >
          <ng-template pTemplate="header">
            <tr>
              <th>{{ common.CODE }}</th>
              <th>{{ common.NAME }}</th>
              <th>{{ ui.BARCODE_COLUMN }}</th>
              <th>{{ ui.TYPE_COLUMN }}</th>
              <th>{{ ui.PATH_COLUMN }}</th>
              <th style="width: 9rem"></th>
            </tr>
          </ng-template>
          <ng-template pTemplate="body" let-u>
            <tr [class.focused-row]="u.id === focusedId()">
              <td><code>{{ u.codigo }}</code></td>
              <td>{{ u.nombre === u.codigo ? emptyValue : u.nombre }}</td>
              <td>{{ u.codigoBarrasLabel }}</td>
              <td>{{ u.tipoUbicacionLabel }}</td>
              <td><app-location-path [segments]="u.ruta" /></td>
              <td>
                <div class="action-buttons">
                  <p-button
                    icon="pi pi-tag"
                    [text]="true"
                    [rounded]="true"
                    severity="secondary"
                    [ariaLabel]="labelUi.ACTION + ' ' + u.codigo"
                    [pTooltip]="labelUi.ACTION"
                    tooltipPosition="top"
                    (onClick)="abrirEtiqueta(u)"
                  />
                  <p-button
                    icon="pi pi-pencil"
                    [text]="true"
                    [rounded]="true"
                    severity="secondary"
                    [pTooltip]="common.EDIT"
                    tooltipPosition="top"
                    (onClick)="abrirEdicion(u)"
                  />
                  <p-button
                    icon="pi pi-trash"
                    [text]="true"
                    [rounded]="true"
                    severity="danger"
                    [pTooltip]="common.DEACTIVATE"
                    tooltipPosition="top"
                    (onClick)="confirmarDesactivar(u)"
                  />
                </div>
              </td>
            </tr>
          </ng-template>
          <ng-template pTemplate="emptymessage">
            <tr><td colspan="6" class="empty-msg">{{ ui.EMPTY }}</td></tr>
          </ng-template>
        </p-table>
      </div>
    }

    <app-label-preview-dialog [(visible)]="labelVisible" [title]="labelTitle()" [source]="labelSource()" />

    <p-dialog
      [header]="editingId() ? ui.EDIT_TITLE : ui.NEW_TITLE"
      [(visible)]="dialogoVisible"
      [modal]="true"
      [draggable]="false"
      styleClass="dialog-lg"
      (onHide)="resetDialog()"
    >
      <form class="form" [formGroup]="form" (ngSubmit)="guardar()" novalidate>
        @if (saveError()) {
          <p-message class="form-alert" severity="error" [text]="saveError()!" />
        }

        <app-form-section [heading]="ui.SECTIONS.IDENTITY">
          <div class="form-grid">
            <app-form-field [label]="common.CODE" for="ubicacion-codigo" [control]="form.controls.codigo"
              [hint]="editingId() ? common.CODE_LOCKED : ui.CODE_HELP">
              <input id="ubicacion-codigo" pInputText formControlName="codigo" maxlength="50" [placeholder]="ui.PLACEHOLDERS.CODE" [readonly]="!!editingId()" />
            </app-form-field>
            <app-form-field [label]="common.NAME" for="ubicacion-nombre" [control]="form.controls.nombre">
              <input id="ubicacion-nombre" pInputText formControlName="nombre" maxlength="200" />
            </app-form-field>
            <app-form-field [label]="ui.BARCODE" for="ubicacion-codigo-barras" [control]="form.controls.codigoBarras" [hint]="ui.BARCODE_HELP">
              <input id="ubicacion-codigo-barras" pInputText formControlName="codigoBarras" maxlength="100" />
            </app-form-field>
            <app-form-field [label]="ui.TYPE" for="ubicacion-tipo">
              <p-select inputId="ubicacion-tipo" formControlName="tipoUbicacion" [options]="tipoUbicacionOpciones"
                optionLabel="label" optionValue="value" [placeholder]="ui.TYPE_PLACEHOLDER" [showClear]="true" appendTo="body" />
            </app-form-field>
            <app-form-field [label]="ui.ZONE_TYPE" for="ubicacion-tipo-zona">
              <p-select inputId="ubicacion-tipo-zona" formControlName="tipoZona" [options]="tipoZonaOpciones"
                optionLabel="label" optionValue="value" [placeholder]="common.UNDEFINED" [showClear]="true" appendTo="body" />
            </app-form-field>
            <app-form-field [label]="ui.ENVIRONMENT" for="ubicacion-ambiente" [control]="form.controls.ambiente">
              <input id="ubicacion-ambiente" pInputText formControlName="ambiente" maxlength="20" [placeholder]="ui.PLACEHOLDERS.ENVIRONMENT" />
            </app-form-field>
          </div>
        </app-form-section>

        <app-form-section [heading]="ui.SECTIONS.POSITION" [description]="ui.SECTIONS.POSITION_HELP">
          <div class="form-grid form-grid--1">
            <app-form-field [label]="nodeUi.NODE" for="ubicacion-nodo" [hint]="nodeUi.HELP">
              <app-structure-node-picker inputId="ubicacion-nodo" formControlName="nodoId" [bodegaId]="bodegaControl.value" />
            </app-form-field>
          </div>
          <div class="form-grid form-grid--3">
            <app-form-field [label]="ui.ZONE" for="ubicacion-zona" [control]="form.controls.zona">
              <input id="ubicacion-zona" pInputText formControlName="zona" maxlength="30" [placeholder]="ui.PLACEHOLDERS.ZONE" />
            </app-form-field>
            <app-form-field [label]="ui.SUBZONE" for="ubicacion-subzona" [control]="form.controls.subzona">
              <input id="ubicacion-subzona" pInputText formControlName="subzona" maxlength="30" [placeholder]="ui.PLACEHOLDERS.SUBZONE" />
            </app-form-field>
            <app-form-field [label]="ui.AISLE" for="ubicacion-pasillo" [control]="form.controls.pasillo">
              <input id="ubicacion-pasillo" pInputText formControlName="pasillo" maxlength="20" [placeholder]="ui.PLACEHOLDERS.AISLE" />
            </app-form-field>
            <app-form-field [label]="ui.RACK" for="ubicacion-estante" [control]="form.controls.estante">
              <input id="ubicacion-estante" pInputText formControlName="estante" maxlength="20" [placeholder]="ui.PLACEHOLDERS.RACK" />
            </app-form-field>
            <app-form-field [label]="ui.LEVEL" for="ubicacion-nivel" [control]="form.controls.nivel">
              <input id="ubicacion-nivel" pInputText formControlName="nivel" maxlength="20" [placeholder]="ui.PLACEHOLDERS.LEVEL" />
            </app-form-field>
            <app-form-field [label]="ui.POSITION" for="ubicacion-posicion" [control]="form.controls.posicion">
              <input id="ubicacion-posicion" pInputText formControlName="posicion" maxlength="20" [placeholder]="ui.PLACEHOLDERS.POSITION" />
            </app-form-field>
          </div>
        </app-form-section>

        <app-form-section [heading]="ui.SECTIONS.CAPACITY" [description]="ui.SECTIONS.CAPACITY_HELP">
          <div class="form-grid form-grid--3">
            <app-form-field [label]="ui.WIDTH" for="ubicacion-ancho">
              <p-inputnumber inputId="ubicacion-ancho" formControlName="anchoCm" [min]="0" [maxFractionDigits]="2" [placeholder]="ui.PLACEHOLDERS.WIDTH" />
            </app-form-field>
            <app-form-field [label]="ui.HEIGHT" for="ubicacion-alto">
              <p-inputnumber inputId="ubicacion-alto" formControlName="altoCm" [min]="0" [maxFractionDigits]="2" [placeholder]="ui.PLACEHOLDERS.HEIGHT" />
            </app-form-field>
            <app-form-field [label]="ui.DEPTH" for="ubicacion-prof">
              <p-inputnumber inputId="ubicacion-prof" formControlName="profundidadCm" [min]="0" [maxFractionDigits]="2" [placeholder]="ui.PLACEHOLDERS.DEPTH" />
            </app-form-field>
          </div>
          <div class="form-grid">
            <app-form-field [label]="ui.MAX_VOLUME" for="ubicacion-volumen">
              <p-inputnumber inputId="ubicacion-volumen" formControlName="volumenMaximoM3" [min]="0" [maxFractionDigits]="2" [placeholder]="ui.PLACEHOLDERS.MAX_VOLUME" />
            </app-form-field>
            <app-form-field [label]="ui.MAX_WEIGHT" for="ubicacion-peso">
              <p-inputnumber inputId="ubicacion-peso" formControlName="pesoMaximoKg" [min]="0" [maxFractionDigits]="2" [placeholder]="ui.PLACEHOLDERS.MAX_WEIGHT" />
            </app-form-field>
          </div>
        </app-form-section>

        <app-form-section [heading]="ui.SECTIONS.PERMISSIONS">
          <div class="form-grid form-grid--3">
            <div class="form-check">
              <p-checkbox inputId="ubicacion-permite-picking" formControlName="permitePicking" [binary]="true" />
              <label for="ubicacion-permite-picking">{{ ui.ALLOWS_PICKING }} <span class="field-hint">{{ ui.ALLOWS_PICKING_HINT }}</span></label>
            </div>
            <div class="form-check">
              <p-checkbox inputId="ubicacion-permite-reserva" formControlName="permiteReserva" [binary]="true" />
              <label for="ubicacion-permite-reserva">{{ ui.ALLOWS_RESERVATION }} <span class="field-hint">{{ ui.ALLOWS_RESERVATION_HINT }}</span></label>
            </div>
            <div class="form-check">
              <p-checkbox inputId="ubicacion-permite-cuarentena" formControlName="permiteCuarentena" [binary]="true" />
              <label for="ubicacion-permite-cuarentena">{{ ui.ALLOWS_QUARANTINE }} <span class="field-hint">{{ ui.ALLOWS_QUARANTINE_HINT }}</span></label>
            </div>
          </div>
        </app-form-section>
      </form>
      <ng-template pTemplate="footer">
        <p-button [label]="common.CANCEL" [text]="true" severity="secondary" (onClick)="dialogoVisible = false" />
        <p-button [label]="editingId() ? common.SAVE : common.CREATE" icon="pi pi-check" (onClick)="guardar()" [loading]="guardando()" />
      </ng-template>
    </p-dialog>
  `,
})
export class UbicacionesPageComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  readonly ui = ALMACENES_UI.UBICACIONES;
  readonly common = ALMACENES_UI.COMMON;
  private readonly injector = inject(Injector);
  private readonly ubicacionService = inject(UbicacionService);
  private readonly bodegaService = inject(BodegaService);
  private readonly warehouses = inject(WarehouseCacheService);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly messageService = inject(MessageService);
  private readonly etiquetas = inject(EtiquetaService);
  readonly labelUi = INVENTARIO_UI.LABELS;
  private readonly route = inject(ActivatedRoute);
  readonly focusedId = signal<number | null>(null);
  readonly labelVisible = signal(false);
  readonly labelTitle = signal('');
  readonly labelSource = signal<LabelSource | null>(null);

  readonly emptyValue = UI_MESSAGES.EMPTY_VALUE;
  readonly selectBodegaMessage = UI_MESSAGES.SELECT_BODEGA;
  readonly bodegas = signal<BodegaResponse[]>([]);
  readonly bodegaOptions = computed(() => warehouseOptions(this.bodegas()));
  readonly ubicaciones = signal<UbicacionResponse[]>([]);
  readonly rows = computed<UbicacionRow[]>(() =>
    this.ubicaciones().map(item => ({
      ...item,
      // The warehouse is already chosen and the location itself has its own columns.
      ruta: this.warehouses.pathOfLocation(item).slice(1, -1),
      codigoBarrasLabel: item.codigoBarras || this.emptyValue,
      tipoUbicacionLabel: item.tipoUbicacion || 'GENERAL',
    })),
  );
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly guardando = signal(false);
  readonly submitted = signal(false);
  readonly saveError = signal<string | null>(null);
  readonly editingId = signal<number | null>(null);
  readonly bodegaControl = new FormControl<number | null>(null);

  abrirEtiqueta(u: UbicacionResponse): void {
    this.labelTitle.set(this.labelUi.LOCATION_TITLE(u.codigo));
    this.labelSource.set(this.etiquetas.ubicacion(u.id, `ubicacion-${u.codigo}`));
    this.labelVisible.set(true);
  }

  dialogoVisible = false;
  private originalNodeId: number | null = null;

  readonly tipoZonaOpciones = ZONE_TYPE_OPTIONS;
  readonly tipoUbicacionOpciones = LOCATION_TYPE_OPTIONS;
  readonly nodeUi = ESTRUCTURA_UI.LOCATION_PICKER;

  readonly form: UbicacionForm = new FormGroup({
    codigo: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    nombre: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    codigoBarras: new FormControl('', { nonNullable: true }),
    tipoUbicacion: new FormControl('', { nonNullable: true }),
    zona: new FormControl('', { nonNullable: true }),
    subzona: new FormControl('', { nonNullable: true }),
    pasillo: new FormControl('', { nonNullable: true }),
    estante: new FormControl('', { nonNullable: true }),
    nivel: new FormControl('', { nonNullable: true }),
    posicion: new FormControl('', { nonNullable: true }),
    tipoZona: new FormControl('', { nonNullable: true }),
    ambiente: new FormControl('', { nonNullable: true }),
    anchoCm: new FormControl<number | null>(null),
    altoCm: new FormControl<number | null>(null),
    profundidadCm: new FormControl<number | null>(null),
    volumenMaximoM3: new FormControl<number | null>(null),
    pesoMaximoKg: new FormControl<number | null>(null),
    permitePicking: new FormControl(true, { nonNullable: true }),
    permiteReserva: new FormControl(true, { nonNullable: true }),
    permiteCuarentena: new FormControl(false, { nonNullable: true }),
    nodoId: new FormControl<number | null>(null),
  });

  ngOnInit(): void {
    this.bodegaService.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: bodegas => this.bodegas.set(bodegas),
      error: (err: any) => this.error.set(err?.userMessage ?? UI_MESSAGES.LOAD_BODEGAS),
    });

    this.bodegaControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(bodegaId => {
        this.ubicaciones.set([]);
        this.error.set(null);

        if (bodegaId) {
          this.cargar(bodegaId);
        }
      });

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const positive = (value: string | null) => { const n = Number(value); return Number.isInteger(n) && n > 0 ? n : null; };
      this.focusedId.set(positive(params.get('id')));
      const bodegaId = positive(params.get('bodegaId'));
      if (bodegaId && bodegaId !== this.bodegaControl.value) this.bodegaControl.setValue(bodegaId);
    });
  }

  cargar(bodegaId: number): void {
    this.warehouses.loadBodegas();
    this.warehouses.ensureLocations([bodegaId], true);
    this.cargando.set(true);
    this.error.set(null);

    this.ubicacionService.listarPorBodega(bodegaId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: data => {
        this.ubicaciones.set(data);
        this.cargando.set(false);
      },
      error: (err: any) => {
        this.error.set(err?.userMessage ?? UI_MESSAGES.LOAD_UBICACIONES);
        this.cargando.set(false);
      },
    });
  }

  abrirDialogo(): void {
    this.resetDialog();
    this.editingId.set(null);
    this.dialogoVisible = true;
  }

  abrirEdicion(ubicacion: UbicacionResponse): void {
    this.resetDialog();
    this.editingId.set(ubicacion.id);
    this.form.patchValue({
      codigo: ubicacion.codigo,
      nombre: ubicacion.nombre,
      codigoBarras: ubicacion.codigoBarras ?? '',
      tipoUbicacion: ubicacion.tipoUbicacion ?? '',
      zona: ubicacion.zona ?? '',
      subzona: ubicacion.subzona ?? '',
      pasillo: ubicacion.pasillo ?? '',
      estante: ubicacion.estante ?? '',
      nivel: ubicacion.nivel ?? '',
      posicion: ubicacion.posicion ?? '',
      tipoZona: ubicacion.tipoZona ?? '',
      ambiente: ubicacion.ambiente ?? '',
      anchoCm: ubicacion.anchoCm ?? null,
      altoCm: ubicacion.altoCm ?? null,
      profundidadCm: ubicacion.profundidadCm ?? null,
      volumenMaximoM3: ubicacion.volumenMaximoM3 ?? null,
      pesoMaximoKg: ubicacion.pesoMaximoKg ?? null,
      permitePicking: ubicacion.permitePicking ?? true,
      permiteReserva: ubicacion.permiteReserva ?? true,
      permiteCuarentena: ubicacion.permiteCuarentena ?? false,
      nodoId: ubicacion.nodoId ?? null,
    });
    this.originalNodeId = ubicacion.nodoId ?? null;
    this.dialogoVisible = true;
  }

  guardar(): void {
    this.submitted.set(true);
    this.saveError.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }

    this.guardando.set(true);
    const id = this.editingId();

    if (id) {
      this.ubicacionService.actualizar(id, this.buildUpdateRequest()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.dialogoVisible = false;
          this.guardando.set(false);
          this.messageService.add({ severity: 'success', summary: this.ui.UPDATED, detail: UI_MESSAGES.UPDATE_UBICACION_SUCCESS });
          this.resetDialog();
          this.recargar();
        },
        error: (err: any) => {
          this.saveError.set(err?.userMessage ?? UI_MESSAGES.UPDATE_UBICACION);
          this.guardando.set(false);
        },
      });
    } else {
      this.ubicacionService.crear(this.buildCreateRequest()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: () => {
          this.dialogoVisible = false;
          this.guardando.set(false);
          this.messageService.add({ severity: 'success', summary: this.ui.CREATED, detail: UI_MESSAGES.CREATE_UBICACION_SUCCESS });
          this.resetDialog();
          this.recargar();
        },
        error: (err: any) => {
          this.saveError.set(err?.userMessage ?? UI_MESSAGES.CREATE_UBICACION);
          this.guardando.set(false);
        },
      });
    }
  }

  confirmarDesactivar(ubicacion: UbicacionResponse): void {
    this.confirmationService.confirm({
      message: this.ui.DEACTIVATE_CONFIRM,
      header: this.common.DEACTIVATE_TITLE(ubicacion.nombre),
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.common.DEACTIVATE,
      rejectLabel: this.common.CANCEL,
      acceptButtonStyleClass: 'p-button-danger',
      accept: () => this.desactivar(ubicacion.id),
    });
  }

  resetDialog(): void {
    this.form.reset({
      codigo: '', nombre: '', codigoBarras: '', tipoUbicacion: '',
      zona: '', subzona: '', pasillo: '', estante: '', nivel: '', posicion: '', tipoZona: '', ambiente: '',
      anchoCm: null, altoCm: null, profundidadCm: null, volumenMaximoM3: null, pesoMaximoKg: null,
      permitePicking: true, permiteReserva: true, permiteCuarentena: false, nodoId: null,
    });
    this.originalNodeId = null;
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.submitted.set(false);
    this.saveError.set(null);
    this.editingId.set(null);
  }

  private recargar(): void {
    const bodegaId = this.bodegaControl.value;
    if (bodegaId) {
      this.cargar(bodegaId);
    }
  }

  private desactivar(id: number): void {
    this.ubicacionService.desactivar(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: this.ui.DEACTIVATED, detail: this.ui.DEACTIVATED_DETAIL });
        this.recargar();
      },
      error: (err: any) => {
        this.messageService.add({ severity: 'error', summary: this.common.ERROR, detail: err?.userMessage ?? this.ui.DEACTIVATE_ERROR });
      },
    });
  }

  private buildCreateRequest(): CrearUbicacionRequest {
    const v = this.form.getRawValue();
    return {
      bodegaId: this.bodegaControl.value!,
      codigo: v.codigo.trim(),
      nombre: v.nombre.trim(),
      codigoBarras: this.opt(v.codigoBarras),
      tipoUbicacion: this.opt(v.tipoUbicacion),
      zona: this.opt(v.zona),
      subzona: this.opt(v.subzona),
      pasillo: this.opt(v.pasillo),
      estante: this.opt(v.estante),
      nivel: this.opt(v.nivel),
      posicion: this.opt(v.posicion),
      tipoZona: this.opt(v.tipoZona),
      ambiente: this.opt(v.ambiente),
      anchoCm: v.anchoCm ?? undefined,
      altoCm: v.altoCm ?? undefined,
      profundidadCm: v.profundidadCm ?? undefined,
      volumenMaximoM3: v.volumenMaximoM3 ?? undefined,
      pesoMaximoKg: v.pesoMaximoKg ?? undefined,
      permitePicking: v.permitePicking,
      permiteReserva: v.permiteReserva,
      permiteCuarentena: v.permiteCuarentena,
      nodoId: v.nodoId ?? undefined,
    };
  }

  private buildUpdateRequest(): ActualizarUbicacionRequest {
    const v = this.form.getRawValue();
    return {
      nombre: v.nombre.trim(),
      codigoBarras: this.opt(v.codigoBarras),
      tipoUbicacion: this.opt(v.tipoUbicacion),
      zona: this.opt(v.zona),
      subzona: this.opt(v.subzona),
      pasillo: this.opt(v.pasillo),
      estante: this.opt(v.estante),
      nivel: this.opt(v.nivel),
      posicion: this.opt(v.posicion),
      tipoZona: this.opt(v.tipoZona),
      ambiente: this.opt(v.ambiente),
      anchoCm: v.anchoCm ?? undefined,
      altoCm: v.altoCm ?? undefined,
      profundidadCm: v.profundidadCm ?? undefined,
      volumenMaximoM3: v.volumenMaximoM3 ?? undefined,
      pesoMaximoKg: v.pesoMaximoKg ?? undefined,
      permitePicking: v.permitePicking,
      permiteReserva: v.permiteReserva,
      permiteCuarentena: v.permiteCuarentena,
      nodoId: v.nodoId !== null && v.nodoId !== this.originalNodeId ? v.nodoId : undefined,
    };
  }

  // A cleared p-select writes null even into a non-nullable control.
  private opt(value: string | null): string | undefined {
    const t = value?.trim();
    return t || undefined;
  }
}
