import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, Injector } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { InputTextModule } from 'primeng/inputtext';
import { Subject, catchError, of, switchMap } from 'rxjs';
import { COMPRAS_UI, SOLICITUD_UI } from '@core/constants';
import { BodegaResponse, OpcionUnidad, SolicitudCompra, SolicitudCompraRequest, Sucursal, TipoDimension, UnidadSeleccion, PrioridadSolicitud } from '@core/models';
import { ScopeOptionsService, SessionService, SolicitudCompraService } from '@core/services';
import { proposedBranch } from '@core/utils/scope-options';
import { optionBody } from '@core/utils/unidad-opcion';
import { warehouseOptions } from '@core/utils/warehouse-branch';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { UnidadPickerComponent } from '@shared/components/unidad-picker/unidad-picker.component';
import { UiError, fromIsoDate, serverDetail, toIsoDate } from '../ordenes/orden-utils';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { DimensionesCompraService } from '../dimensiones-compra.service';

type LineForm = FormGroup<{
  productoId: FormControl<number | null>;
  unidadId: FormControl<number | null>;
  presentacionId: FormControl<number | null>;
  cantidad: FormControl<number | null>;
  proveedorSugeridoId: FormControl<number | null>;
  precioEstimado: FormControl<number | null>;
}>;

const newLine = (): LineForm => new FormGroup({
  productoId: new FormControl<number | null>(null, Validators.required),
  unidadId: new FormControl<number | null>(null),
  presentacionId: new FormControl<number | null>(null),
  cantidad: new FormControl<number | null>(null, [Validators.required, Validators.min(0.000001)]),
  proveedorSugeridoId: new FormControl<number | null>(null),
  precioEstimado: new FormControl<number | null>(null, Validators.min(0)),
});

@Component({
  selector: 'app-solicitud-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, DatePickerModule, FechaInicialDirective, InputNumberModule, MessageModule,
    InputTextModule, ProgressSpinnerModule, SelectModule, TextareaModule, ProductoPickerComponent, TerceroPickerComponent,
    UnidadPickerComponent, FormFieldComponent],
  template: `
    <div class="page-header">
      <div><h1>{{ requestId === null ? ui.NEW_TITLE : ui.EDIT_TITLE }}</h1></div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/compras/solicitudes" />
    </div>

    <section class="surface-panel">
      @if (error()) { <div role="alert"><p-message severity="error" [text]="error()!" /></div> }

      @if (loading()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
      } @else {
        <form class="stack" [formGroup]="form" (ngSubmit)="save()" novalidate>
          <div class="grid">
            @if (branches().length > 1) {
              <app-form-field class="field" [label]="ui.FIELDS.BRANCH" for="sc-sucursal" [control]="form.controls.sucursalId" [error]="fieldErrors.of('sucursalId')">
                <p-select inputId="sc-sucursal" formControlName="sucursalId" [options]="branches()" optionLabel="nombre"
                  optionValue="id" appendTo="body" />
              </app-form-field>
            }
            <app-form-field class="field" [label]="ui.FIELDS.WAREHOUSE" for="sc-bodega" [control]="form.controls.bodegaId" [error]="fieldErrors.of('bodegaId')">
              <p-select inputId="sc-bodega" formControlName="bodegaId" [options]="warehouses()" optionLabel="label"
                optionValue="id" [showClear]="true" [filter]="true" filterBy="label" appendTo="body" />
            </app-form-field>
            <app-form-field class="field" [label]="ui.FIELDS.NEEDED" for="sc-fecha" [control]="form.controls.fechaRequerida" [error]="fieldErrors.of('fechaRequerida')">
              <p-datepicker appFechaInicial inputId="sc-fecha" formControlName="fechaRequerida" dateFormat="dd/mm/yy" [showIcon]="true"
                [showClear]="true" appendTo="body" />
            </app-form-field>
          </div>
          <div class="grid">
            <app-form-field class="field" [label]="ui.PRIORITY" for="sc-prioridad" [error]="fieldErrors.of('prioridad')">
              <p-select inputId="sc-prioridad" formControlName="prioridad" [options]="priorities" optionLabel="label" optionValue="value" appendTo="body" />
            </app-form-field>
            <app-form-field class="field" [label]="ui.FIELDS.DEPARTMENT" for="sc-depto" [hint]="ui.DEPARTMENT_HINT"
              [error]="fieldErrors.of('departamento')">
              <input pInputText id="sc-depto" formControlName="departamento" maxlength="100" />
            </app-form-field>
            @if (centers().length) {
              <app-form-field class="field" [label]="ui.FIELDS.COST_CENTER" for="sc-centro" [error]="fieldErrors.of('centroCostoId')">
                <p-select inputId="sc-centro" formControlName="centroCostoId" [options]="centers()" optionLabel="label" optionValue="id"
                  [showClear]="true" [filter]="true" filterBy="label" appendTo="body" />
              </app-form-field>
            }
            @if (projects().length) {
              <app-form-field class="field" [label]="ui.FIELDS.PROJECT" for="sc-proyecto" [error]="fieldErrors.of('proyectoId')">
                <p-select inputId="sc-proyecto" formControlName="proyectoId" [options]="projects()" optionLabel="label" optionValue="id"
                  [showClear]="true" [filter]="true" filterBy="label" appendTo="body" />
              </app-form-field>
            }
          </div>
          <app-form-field class="field" [label]="ui.FIELDS.REASON" for="sc-motivo" [control]="form.controls.motivo" [error]="fieldErrors.of('motivo')">
            <textarea pTextarea id="sc-motivo" formControlName="motivo" rows="2" maxlength="500"></textarea>
          </app-form-field>

          <h2>{{ ui.LINES }}</h2>
          <div formArrayName="lineas" class="stack">
            @for (line of lines.controls; track line; let i = $index) {
              <div class="line" [formGroupName]="i">
                <app-form-field class="field product" [label]="ui.FIELDS.PRODUCT" [for]="'sc-prod-' + i" [control]="line.controls.productoId"
                  [error]="fieldErrors.of('lineas.' + i + '.productoId')">
                  <app-producto-picker formControlName="productoId" [inputId]="'sc-prod-' + i" />
                </app-form-field>
                <app-form-field class="field" [label]="ui.FIELDS.UNIT" [for]="'sc-uni-' + i"
                  [error]="fieldErrors.of('lineas.' + i + '.unidadId')">
                  @if (line.controls.productoId.value !== null) {
                    <app-unidad-picker [inputId]="'sc-uni-' + i" [productoId]="line.controls.productoId.value" uso="compra"
                      [cantidad]="line.controls.cantidad.value" [initial]="initial(line)" (selectionChange)="onUnit(line, $event)" />
                  }
                </app-form-field>
                <app-form-field class="field" [label]="ui.FIELDS.QUANTITY" [for]="'sc-cant-' + i" [control]="line.controls.cantidad" [messages]="{ min: ui.QUANTITY_POSITIVE }"
                  [error]="fieldErrors.of('lineas.' + i + '.cantidad')">
                  <p-inputNumber [inputId]="'sc-cant-' + i" formControlName="cantidad" [inputStyle]="{ width: '100%' }" [min]="0" [maxFractionDigits]="4"
                    [useGrouping]="false" />
                </app-form-field>
                <app-form-field class="field" [label]="ui.FIELDS.ESTIMATED_PRICE" [for]="'sc-precio-' + i"
                  [error]="fieldErrors.of('lineas.' + i + '.precioEstimado')">
                  <p-inputNumber [inputId]="'sc-precio-' + i" formControlName="precioEstimado" mode="currency" currency="USD" locale="en-US"
                    [inputStyle]="{ width: '100%' }" [min]="0" [minFractionDigits]="2" [maxFractionDigits]="6" />
                </app-form-field>
                <app-form-field class="field product" [label]="ui.FIELDS.SUGGESTED" [for]="'sc-prov-' + i"
                  [error]="fieldErrors.of('lineas.' + i + '.proveedorSugeridoId')">
                  <app-tercero-picker formControlName="proveedorSugeridoId" partyRole="PROVEEDOR" [inputId]="'sc-prov-' + i" />
                </app-form-field>
                <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true"
                  [ariaLabel]="ui.REMOVE_LINE(i + 1)" [disabled]="lines.length === 1" (onClick)="lines.removeAt(i)" />
              </div>
            }
          </div>
          <div><p-button type="button" [label]="ui.ADD_LINE" icon="pi pi-plus" severity="secondary" [outlined]="true"
            size="small" (onClick)="addLine()" /></div>

          @if (invalid()) { <p-message severity="error" role="alert" [text]="invalid()!" /> }
          <div><p-button type="submit" [label]="ui.SAVE" icon="pi pi-check" [loading]="saving()" /></div>
        </form>
      }
    </section>
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 1rem; }
    .field { display: flex; flex-direction: column; gap: 0.35rem; min-width: 0; }
    .line { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 0.75rem; }
    .line .field { flex: 1 1 9rem; }
    .line .product { flex: 2 1 16rem; }
    h2 { margin: 0; font-size: 1.1rem; }
  `,
})
export class SolicitudFormPageComponent {
  private readonly api = inject(SolicitudCompraService);
  private readonly scopeOptions = inject(ScopeOptionsService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dimensionApi = inject(DimensionesCompraService);
  private readonly injector = inject(Injector);
  private readonly initialOptions = new WeakMap<LineForm, OpcionUnidad>();
  private readonly warehouseQuery = new Subject<number | null>();
  private idempotencyKey = crypto.randomUUID();
  private version = 0;

  readonly ui = SOLICITUD_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly requestId = Number(inject(ActivatedRoute).snapshot.paramMap.get('id')) || null;
  readonly branches = signal<Sucursal[]>([]);
  readonly warehouses = signal<{ id: number; label: string }[]>([]);
  readonly loading = signal(this.requestId !== null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly invalid = signal<string | null>(null);

  readonly priorities = (['BAJA', 'NORMAL', 'ALTA', 'URGENTE'] as const)
    .map(value => ({ value, label: SOLICITUD_UI.PRIORITIES[value] }));
  readonly form = new FormGroup({
    sucursalId: new FormControl<number | null>(null),
    bodegaId: new FormControl<number | null>(null),
    fechaRequerida: new FormControl<Date | null>(null),
    motivo: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(500)] }),
    lineas: new FormArray<LineForm>([]),
    prioridad: new FormControl<PrioridadSolicitud>('NORMAL', { nonNullable: true }),
    departamento: new FormControl('', { nonNullable: true }),
    centroCostoId: new FormControl<number | null>(null),
    proyectoId: new FormControl<number | null>(null),
  });
  readonly centers = signal<{ id: number; label: string }[]>([]);
  readonly projects = signal<{ id: number; label: string }[]>([]);

  readonly fieldErrors = serverFieldErrors([this.form]);

  get lines(): FormArray<LineForm> { return this.form.controls.lineas; }

  constructor() {
    this.warehouseQuery.pipe(
      switchMap(branch => this.scopeOptions.warehouses(branch).pipe(catchError(() => of<BodegaResponse[]>([])))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(list => this.warehouses.set(warehouseOptions(list)));
    this.form.controls.sucursalId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(branch => {
      this.form.controls.bodegaId.setValue(null);
      this.warehouseQuery.next(branch);
    });
    // Without permission the stored dimensions are kept as they came.
    if (this.dimensionApi.allowed()) {
      this.loadDimensions('CENTRO_COSTO', this.centers);
      this.loadDimensions('PROYECTO', this.projects);
    }
    // Sin sucursales el servidor usa la activa o la casa matriz.
    this.scopeOptions.branches().pipe(catchError(() => of<Sucursal[]>([])), takeUntilDestroyed(this.destroyRef))
      .subscribe(list => {
        this.branches.set(list.filter(b => b.activa));
        const control = this.form.controls.sucursalId;
        if (this.requestId === null) control.setValue(proposedBranch(this.branches(), this.session.branchId()));
      });
    if (this.requestId === null) {
      this.addLine();
    } else {
      this.api.obtener(this.requestId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: request => this.fill(request),
        error: (err: UiError) => {
          this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
          this.loading.set(false);
        },
      });
    }
  }

  addLine(): void { this.lines.push(this.watched(newLine())); }

  initial(line: LineForm): OpcionUnidad | null { return this.initialOptions.get(line) ?? null; }

  onUnit(line: LineForm, selection: UnidadSeleccion | null): void {
    if (!selection) return;
    line.controls.unidadId.setValue(selection.unidadId ?? null);
    line.controls.presentacionId.setValue(selection.presentacionId ?? null);
  }

  save(): void {
    if (this.saving()) return;
    const ids = this.lines.controls.map(l => l.controls.productoId.value);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.invalid.set(null);
      focusFirstError(this.injector);
      return;
    }
    const problem = new Set(ids).size !== ids.length ? this.ui.DUPLICATED : null;
    this.invalid.set(problem);
    if (problem) return;
    this.saving.set(true);
    this.error.set(null);
    const command = this.requestId === null ? this.api.crear(this.toRequest(), this.idempotencyKey)
      : this.api.actualizar(this.requestId, this.version, this.toRequest());
    command.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => void this.router.navigate(['/compras/solicitudes', saved.id], { state: { notice: this.ui.SAVED } }),
      error: (err: UiError) => {
        if (this.fieldErrors.show(err)) focusFirstError(this.injector);
        if (err.status && err.status < 500) this.idempotencyKey = crypto.randomUUID();
        this.error.set(serverDetail(err) || this.ui.ACTION_ERROR);
        this.saving.set(false);
      },
    });
  }

  private loadDimensions(type: TipoDimension, target: typeof this.centers): void {
    this.dimensionApi.opciones(type).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => target.set(list.map(d => ({ id: d.id, label: `${d.codigo} · ${d.nombre}` }))),
      error: () => target.set([]),
    });
  }

  private watched(line: LineForm): LineForm {
    line.controls.productoId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.initialOptions.delete(line);
      line.patchValue({ unidadId: null, presentacionId: null });
    });
    return line;
  }

  private toRequest(): SolicitudCompraRequest {
    const v = this.form.getRawValue();
    return {
      ...(v.sucursalId === null ? {} : { sucursalId: v.sucursalId }),
      bodegaId: v.bodegaId,
      fechaRequerida: v.fechaRequerida ? toIsoDate(v.fechaRequerida) : null,
      motivo: v.motivo.trim(),
      prioridad: v.prioridad,
      lineas: v.lineas.map(l => ({
        productoId: l.productoId!, ...optionBody(l), cantidad: l.cantidad!,
        ...(l.proveedorSugeridoId === null ? {} : { proveedorSugeridoId: l.proveedorSugeridoId }),
        ...(l.precioEstimado === null ? {} : { precioEstimado: l.precioEstimado }),
      })),
      ...(v.departamento.trim() ? { departamento: v.departamento.trim() } : {}),
      ...(v.centroCostoId === null ? {} : { centroCostoId: v.centroCostoId }),
      ...(v.proyectoId === null ? {} : { proyectoId: v.proyectoId }),
    };
  }

  private fill(request: SolicitudCompra): void {
    this.version = request.version;
    for (const line of request.lineas) {
      const group = this.watched(newLine());
      group.patchValue({
        productoId: line.productoId, cantidad: line.cantidad, proveedorSugeridoId: line.proveedorSugeridoId,
        unidadId: line.unidadId, presentacionId: line.presentacionId, precioEstimado: line.precioEstimado ?? null,
      });
      const option = line.presentacionId != null ? { presentacionId: line.presentacionId }
        : line.unidadId != null ? { unidadId: line.unidadId } : null;
      if (option) this.initialOptions.set(group, option);
      this.lines.push(group);
    }
    this.form.controls.sucursalId.setValue(request.sucursalId, { emitEvent: false });
    this.form.patchValue({
      bodegaId: request.bodegaId,
      fechaRequerida: request.fechaRequerida ? fromIsoDate(request.fechaRequerida) : null,
      motivo: request.motivo,
      prioridad: request.prioridad ?? 'NORMAL',
      departamento: request.departamento ?? '',
      centroCostoId: request.centroCostoId ?? null,
      proyectoId: request.proyectoId ?? null,
    }, { emitEvent: false });
    this.warehouseQuery.next(request.sucursalId);
    this.loading.set(false);
  }
}
