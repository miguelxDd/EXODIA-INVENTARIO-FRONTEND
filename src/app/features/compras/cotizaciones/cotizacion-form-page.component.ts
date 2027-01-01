import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, Injector } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { Subject, catchError, forkJoin, of, switchMap } from 'rxjs';
import { DatePickerModule } from 'primeng/datepicker';
import { MultiSelectModule } from 'primeng/multiselect';
import { businessNow, dayStart } from '@core/utils/business-date';
import { COMPRAS_UI, COTIZACION_UI } from '@core/constants';
import { BodegaResponse, CotizacionRequest, Sucursal, UnidadSeleccion } from '@core/models';
import { CotizacionService, ScopeOptionsService, SessionService, SolicitudCompraService } from '@core/services';
import { proposedBranch } from '@core/utils/scope-options';
import { optionBody } from '@core/utils/unidad-opcion';
import { warehouseOptions } from '@core/utils/warehouse-branch';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { TerceroPickerComponent } from '@shared/components/tercero-picker/tercero-picker.component';
import { UnidadPickerComponent } from '@shared/components/unidad-picker/unidad-picker.component';
import { UiError, serverDetail, toIsoDate } from '../ordenes/orden-utils';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';

type LineForm = FormGroup<{
  productoId: FormControl<number | null>;
  unidadId: FormControl<number | null>;
  presentacionId: FormControl<number | null>;
  cantidad: FormControl<number | null>;
}>;

const newLine = (): LineForm => new FormGroup({
  productoId: new FormControl<number | null>(null, Validators.required),
  unidadId: new FormControl<number | null>(null),
  presentacionId: new FormControl<number | null>(null),
  cantidad: new FormControl<number | null>(null, [Validators.required, Validators.min(0.000001)]),
});

@Component({
  selector: 'app-cotizacion-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, InputNumberModule, MessageModule, SelectModule, TextareaModule,
    ProductoPickerComponent, TerceroPickerComponent, UnidadPickerComponent, FormFieldComponent, DatePickerModule, MultiSelectModule],
  template: `
    <div class="page-header">
      <div><h1>{{ ui.NEW_TITLE }}</h1>
        @if (requestNumber()) { <p>{{ ui.FROM_REQUEST(requestNumber()!) }}</p> }
      </div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/compras/cotizaciones" />
    </div>

    <section class="surface-panel">
      @if (error()) { <div role="alert"><p-message severity="error" [text]="error()!" /></div> }

      <form class="stack" [formGroup]="form" (ngSubmit)="save()" novalidate>
        <div class="grid">
          @if (!requestId && branches().length > 1) {
            <app-form-field class="field" [label]="ui.FIELDS.BRANCH" for="co-sucursal" [control]="form.controls.sucursalId" [error]="fieldErrors.of('sucursalId')">
              <p-select inputId="co-sucursal" formControlName="sucursalId" [options]="branches()" optionLabel="nombre"
                optionValue="id" appendTo="body" />
            </app-form-field>
          }
          <app-form-field class="field" [label]="ui.FIELDS.WAREHOUSE" for="co-bodega" [control]="form.controls.bodegaId" [error]="fieldErrors.of('bodegaId')">
            <p-select inputId="co-bodega" formControlName="bodegaId" [options]="warehouses()" optionLabel="label"
              optionValue="id" [showClear]="true" [filter]="true" filterBy="label" appendTo="body" />
          </app-form-field>
          <app-form-field class="field" [label]="ui.CLOSING_DATE" for="co-cierre" [hint]="ui.CLOSING_HINT"
            [error]="fieldErrors.of('fechaCierre')">
            <p-datepicker inputId="co-cierre" formControlName="fechaCierre" dateFormat="dd/mm/yy" [minDate]="today" [showIcon]="true"
              [showClear]="true" appendTo="body" />
          </app-form-field>
        </div>
        @if (others().length) {
          <app-form-field class="field" [label]="ui.OTHER_REQUESTS" for="co-otras" [hint]="ui.OTHER_REQUESTS_HINT"
            [error]="fieldErrors.of('solicitudes')">
            <p-multiselect inputId="co-otras" formControlName="solicitudes" [options]="others()" optionLabel="label" optionValue="id"
              [filter]="true" filterBy="label" display="chip" appendTo="body" />
          </app-form-field>
        }
        <app-form-field class="field" [label]="ui.FIELDS.REASON" for="co-motivo" [control]="form.controls.motivo" [error]="fieldErrors.of('motivo')">
          <textarea pTextarea id="co-motivo" formControlName="motivo" rows="2" maxlength="500"></textarea>
        </app-form-field>

        <h2>{{ ui.FIELDS.SUPPLIERS }}</h2>
        <div formArrayName="proveedores" class="stack">
          @for (supplier of suppliers.controls; track supplier; let i = $index) {
            <div class="line">
              <app-form-field class="field grow" [label]="ui.FIELDS.SUPPLIERS" [for]="'co-prov-' + i"
                [control]="supplier"
                [error]="fieldErrors.of('proveedores.' + i) ?? (i === 0 ? supplierMissing() : null)">
                <app-tercero-picker [formControl]="supplier" partyRole="PROVEEDOR" [inputId]="'co-prov-' + i" />
              </app-form-field>
              <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true"
                [ariaLabel]="ui.REMOVE(i + 1)" [disabled]="suppliers.length === 1" (onClick)="suppliers.removeAt(i)" />
            </div>
          }
        </div>
        <div><p-button type="button" [label]="ui.ADD_SUPPLIER" icon="pi pi-plus" severity="secondary" [outlined]="true"
          size="small" (onClick)="addSupplier()" /></div>

        @if (!requestId) {
          <h2>{{ ui.LINES }}</h2>
          <div formArrayName="lineas" class="stack">
            @for (line of lines.controls; track line; let i = $index) {
              <div class="line" [formGroupName]="i">
                <app-form-field class="field grow" [label]="ui.FIELDS.PRODUCT" [for]="'co-prod-' + i" [control]="line.controls.productoId"
                  [error]="fieldErrors.of('lineas.' + i + '.productoId')">
                  <app-producto-picker formControlName="productoId" [inputId]="'co-prod-' + i" />
                </app-form-field>
                <app-form-field class="field" [label]="ui.FIELDS.UNIT" [for]="'co-uni-' + i"
                  [error]="fieldErrors.of('lineas.' + i + '.unidadId')">
                  @if (line.controls.productoId.value !== null) {
                    <app-unidad-picker [inputId]="'co-uni-' + i" [productoId]="line.controls.productoId.value" uso="compra"
                      [cantidad]="line.controls.cantidad.value" (selectionChange)="onUnit(line, $event)" />
                  }
                </app-form-field>
                <app-form-field class="field" [label]="ui.FIELDS.QUANTITY" [for]="'co-cant-' + i" [control]="line.controls.cantidad" [messages]="{ min: ui.QUANTITY_POSITIVE }"
                  [error]="fieldErrors.of('lineas.' + i + '.cantidad')">
                  <p-inputNumber [inputId]="'co-cant-' + i" formControlName="cantidad" [inputStyle]="{ width: '100%' }" [min]="0"
                    [maxFractionDigits]="4" [useGrouping]="false" />
                </app-form-field>
                <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true" [rounded]="true"
                  [ariaLabel]="ui.REMOVE(i + 1)" [disabled]="lines.length === 1" (onClick)="lines.removeAt(i)" />
              </div>
            }
          </div>
          <div><p-button type="button" [label]="ui.ADD_LINE" icon="pi pi-plus" severity="secondary" [outlined]="true"
            size="small" (onClick)="addLine()" /></div>
        }

        @if (invalid()) { <p-message severity="error" role="alert" [text]="invalid()!" /> }
        <div><p-button type="submit" [label]="ui.SAVE" icon="pi pi-send" [loading]="saving()" /></div>
      </form>
    </section>
  `,
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1rem; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 1rem; }
    .field { display: flex; flex-direction: column; gap: 0.35rem; min-width: 0; }
    .line { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 0.75rem; }
    .line .field { flex: 1 1 9rem; }
    .line .grow { flex: 2 1 18rem; }
    h2 { margin: 0; font-size: 1.1rem; }
  `,
})
export class CotizacionFormPageComponent {
  private readonly api = inject(CotizacionService);
  private readonly scopeOptions = inject(ScopeOptionsService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly warehouseQuery = new Subject<number | null>();
  private idempotencyKey = crypto.randomUUID();
  private lastSubmitted = '';

  readonly ui = COTIZACION_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly requestId = Number(inject(ActivatedRoute).snapshot.queryParamMap.get('solicitudId')) || null;
  readonly requestNumber = signal<string | null>(null);
  readonly branches = signal<Sucursal[]>([]);
  readonly warehouses = signal<{ id: number; label: string }[]>([]);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly invalid = signal<string | null>(null);
  readonly supplierMissing = signal<string | null>(null);

  readonly form = new FormGroup({
    sucursalId: new FormControl<number | null>(null),
    bodegaId: new FormControl<number | null>(null),
    motivo: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(500)] }),
    proveedores: new FormArray<FormControl<number | null>>([]),
    lineas: new FormArray<LineForm>([]),
    fechaCierre: new FormControl<Date | null>(null),
    solicitudes: new FormControl<number[]>([], { nonNullable: true }),
  });
  readonly today = dayStart(businessNow());
  readonly others = signal<{ id: number; label: string }[]>([]);

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  get lines(): FormArray<LineForm> { return this.form.controls.lineas; }
  get suppliers(): FormArray<FormControl<number | null>> { return this.form.controls.proveedores; }

  constructor() {
    this.warehouseQuery.pipe(
      switchMap(branch => this.scopeOptions.warehouses(branch).pipe(catchError(() => of<BodegaResponse[]>([])))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(list => this.warehouses.set(warehouseOptions(list)));
    this.form.controls.sucursalId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(branch => {
      this.form.controls.bodegaId.setValue(null);
      this.warehouseQuery.next(branch);
    });
    this.addSupplier();
    this.addSupplier();
    this.suppliers.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.supplierMissing.set(null));
    if (this.requestId) {
      const requests = inject(SolicitudCompraService);
      requests.obtener(this.requestId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: request => {
          this.requestNumber.set(request.numero);
          this.form.controls.motivo.setValue(request.motivo);
          this.warehouseQuery.next(request.sucursalId);
          this.form.controls.bodegaId.setValue(request.bodegaId);
          this.loadOthers(requests, request.sucursalId);
        },
        error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.LOAD_ERROR),
      });
    } else {
      this.addLine();
      this.scopeOptions.branches().pipe(catchError(() => of<Sucursal[]>([])), takeUntilDestroyed(this.destroyRef))
        .subscribe(list => {
          this.branches.set(list.filter(b => b.activa));
          this.form.controls.sucursalId.setValue(proposedBranch(this.branches(), this.session.branchId()));
        });
    }
  }

  private loadOthers(requests: SolicitudCompraService, branch: number | null): void {
    forkJoin([requests.listar('APROBADA', 0, 100), requests.listar('PARCIAL', 0, 100)])
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: pages => this.others.set(pages.flatMap(p => p.contenido)
          .filter(r => r.id !== this.requestId && r.sucursalId === branch)
          .map(r => ({ id: r.id, label: `${r.numero} · ${r.motivo}` }))),
        error: () => this.others.set([]),
      });
  }

  addSupplier(): void { this.suppliers.push(new FormControl<number | null>(null)); }

  addLine(): void {
    const line = newLine();
    line.controls.productoId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => line.patchValue({ unidadId: null, presentacionId: null }));
    this.lines.push(line);
  }

  onUnit(line: LineForm, selection: UnidadSeleccion | null): void {
    if (!selection) return;
    line.controls.unidadId.setValue(selection.unidadId ?? null);
    line.controls.presentacionId.setValue(selection.presentacionId ?? null);
  }

  save(): void {
    if (this.saving()) return;
    const v = this.form.getRawValue();
    const suppliers = [...new Set(v.proveedores.filter((id): id is number => id !== null))];
    const products = v.lineas.map(l => l.productoId);
    this.supplierMissing.set(suppliers.length ? null : this.ui.SUPPLIER_REQUIRED);
    if (this.form.invalid || !suppliers.length) {
      this.form.markAllAsTouched();
      this.invalid.set(null);
      focusFirstError(this.fieldInjector);
      return;
    }
    const problem = new Set(products).size !== products.length ? this.ui.DUPLICATED : null;
    this.invalid.set(problem);
    if (problem) return;
    const sent = suppliers.map(id => v.proveedores.indexOf(id));
    const request: CotizacionRequest = {
      ...(this.requestId ? { solicitudId: this.requestId }
        : { lineas: v.lineas.map(l => ({ productoId: l.productoId!, ...optionBody(l), cantidad: l.cantidad! })) }),
      ...(this.requestId || v.sucursalId === null ? {} : { sucursalId: v.sucursalId }),
      bodegaId: v.bodegaId,
      motivo: v.motivo.trim(),
      proveedores: suppliers,
      ...(v.solicitudes.length ? { solicitudes: v.solicitudes } : {}),
      ...(v.fechaCierre ? { fechaCierre: toIsoDate(v.fechaCierre) } : {}),
    };
    const serialized = JSON.stringify(request);
    if (serialized !== this.lastSubmitted) {
      this.idempotencyKey = crypto.randomUUID();
      this.lastSubmitted = serialized;
    }
    this.saving.set(true);
    this.error.set(null);
    this.api.crear(request, this.idempotencyKey).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: created => void this.router.navigate(['/compras/cotizaciones', created.id]),
      error: (err: UiError) => {
        if (this.fieldErrors.show(err, { proveedores: sent })) focusFirstError(this.fieldInjector);
        this.error.set(serverDetail(err) || this.ui.ACTION_ERROR);
        this.saving.set(false);
      },
    });
  }
}
