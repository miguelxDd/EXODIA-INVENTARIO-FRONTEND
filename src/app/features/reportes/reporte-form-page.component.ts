import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { Subject, Subscription, catchError, of, switchMap, tap } from 'rxjs';
import {
  REPORTES_UI, REPORTE_AYUDA_FISCAL, REPORTE_FORMATO_LABELS, REPORTE_MESES, REPORTE_PARAMETRO_LABELS,
} from '@core/constants';
import { BodegaResponse, ReporteDefinicion, ReporteFormato, ReporteParametro, Sucursal } from '@core/models';
import { ReporteService, ScopeOptionsService } from '@core/services';
import { ContabilidadService } from '@core/services/contabilidad.service';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import {
  ParametrosForm, UiError, buildParameterForm, loadErrorMessage, periodError, toParameters,
} from './reportes-utils';
import { forbiddenText } from '@core/utils/api-error';
import { warehouseOptions } from '@core/utils/warehouse-branch';
import { ServerFieldErrors } from '@core/utils/server-field-errors';
import { errorText } from '@shared/utils/resource';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';

type FieldKind = 'date' | 'product' | 'branch' | 'warehouse' | 'book' | 'month' | 'number';

interface Field {
  name: string;
  kind: FieldKind;
  label: string;
  hint: string | null;
}

function toField(parameter: ReporteParametro): Field {
  const { nombre, tipo, descripcion } = parameter;
  const label = REPORTE_PARAMETRO_LABELS[nombre] ?? nombre;
  const kind: FieldKind = tipo === 'FECHA' ? 'date'
    : nombre === 'productoId' ? 'product'
      : nombre === 'bodegaId' ? 'warehouse' : nombre === 'sucursalId' ? 'branch'
        : nombre === 'libroId' ? 'book' : nombre === 'mes' ? 'month' : 'number';
  return { name: nombre, kind, label, hint: descripcion && descripcion !== label ? descripcion : null };
}

@Component({
  selector: 'app-reporte-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, RouterLink, ButtonModule, DatePickerModule, FechaInicialDirective, InputNumberModule, MessageModule,
    ProgressSpinnerModule, SelectModule, FormFieldComponent, FormSectionComponent, ProductoPickerComponent,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ report()?.nombre ?? common.CATALOG }}</h1>
        <p>{{ report()?.descripcion }}</p>
      </div>
      <p-button [label]="common.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true"
        routerLink="/reportes/catalogo" />
    </div>

    @if (loading()) {
      <div class="loading-center" role="status" [attr.aria-label]="common.LOADING"><p-progressSpinner /></div>
    } @else if (loadError()) {
      <div class="note" role="alert">
        <p-message severity="error" [text]="loadError()!" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
      </div>
    } @else if (!report()) {
      <p class="empty-msg">{{ ui.NOT_FOUND }}</p>
    } @else {
      <div class="form-page">
        @if (help()) { <p-message severity="info" [text]="help()!" styleClass="block" /> }
        @if (!report()!.permitido) {
          <p-message severity="warn" [text]="common.MODULES_REQUIRED(report()!.modulos)" styleClass="block" />
        }
        <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <app-form-section [heading]="ui.PARAMETERS" [description]="ui.PARAMETERS_HELP" [level]="2" [panel]="true">
            <div class="form-grid">
              @for (field of fields(); track field.name) {
                <app-form-field [label]="field.label" [for]="'param-' + field.name" [control]="form.controls[field.name]"
                  [hint]="field.hint" [error]="(field.name === 'hasta' ? periodMessage()
                    : field.name === 'comparativoHasta' ? comparisonMessage() : null)
                    ?? rejected.of('parametros[' + field.name + ']')">
                  @switch (field.kind) {
                    @case ('date') {
                      <p-datepicker appFechaInicial [inputId]="'param-' + field.name" [formControlName]="field.name" dateFormat="dd/mm/yy"
                        [placeholder]="ui.DATE_PLACEHOLDER" [showIcon]="true" [showClear]="true" appendTo="body" fluid />
                    }
                    @case ('product') {
                      <app-producto-picker [inputId]="'param-' + field.name" [formControlName]="field.name"
                        [placeholder]="ui.SELECT_PRODUCT" />
                    }
                    @case ('branch') {
                      <p-select [inputId]="'param-' + field.name" [formControlName]="field.name"
                        [options]="branchOptions()" optionLabel="label" optionValue="id" [filter]="branchOptions().length > 8"
                        filterBy="label" [showClear]="true" [placeholder]="ui.SELECT_BRANCH" appendTo="body" fluid />
                    }
                    @case ('warehouse') {
                      <p-select [inputId]="'param-' + field.name" [formControlName]="field.name"
                        [options]="warehouseOptions()" optionLabel="label" optionValue="id" [filter]="true"
                        filterBy="label" [loading]="warehousesLoading()" [showClear]="true"
                        [placeholder]="ui.SELECT_WAREHOUSE" appendTo="body" fluid />
                    }
                    @case ('book') {
                      <p-select [inputId]="'param-' + field.name" [formControlName]="field.name"
                        [options]="bookOptions()" optionLabel="label" optionValue="id" [showClear]="true"
                        [placeholder]="ui.MAIN_BOOK" appendTo="body" fluid />
                    }
                    @case ('month') {
                      <p-select [inputId]="'param-' + field.name" [formControlName]="field.name" [options]="months"
                        optionLabel="label" optionValue="value" [placeholder]="ui.SELECT_MONTH" appendTo="body" fluid />
                    }
                    @default {
                      <p-inputnumber [inputId]="'param-' + field.name" [formControlName]="field.name" [min]="1"
                        [useGrouping]="false" fluid />
                    }
                  }
                </app-form-field>
              }
              <app-form-field [label]="ui.FORMAT" for="report-format" [control]="format" [error]="rejected.of('formato')">
                <p-select inputId="report-format" [formControl]="format" [options]="formatOptions()" optionLabel="label"
                  optionValue="value" appendTo="body" fluid />
              </app-form-field>
            </div>
            @if (booksFailed()) {
              <div class="note" role="alert">
                <p-message severity="warn" [text]="ui.BOOKS_ERROR" />
                <p-button [label]="common.RETRY" severity="secondary" [text]="true" (onClick)="loadBooks()" />
              </div>
            }
            @if (branchesFailed()) {
              <div class="note" role="alert">
                <p-message severity="warn" [text]="ui.BRANCHES_ERROR" />
                <p-button [label]="common.RETRY" severity="secondary" [text]="true" (onClick)="loadBranches()" />
              </div>
            }
            @if (warehousesFailed()) {
              <div class="note" role="alert">
                <p-message severity="warn" [text]="ui.WAREHOUSES_ERROR" />
                <p-button [label]="common.RETRY" severity="secondary" [text]="true" (onClick)="loadWarehouses()" />
              </div>
            }
          </app-form-section>

          @if (submitError()) { <p-message severity="error" [text]="submitError()!" role="alert" /> }

          <div class="form-actions">
            <p-button type="submit" [label]="ui.SUBMIT" icon="pi pi-cog" [loading]="submitting()"
              [disabled]="!report()!.permitido" />
          </div>
        </form>
      </div>
    }
  `,
  styles: `
    :host ::ng-deep .block { display: block; margin-bottom: var(--space-md); }
    .note { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs); }
  `,
})
export class ReporteFormPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly reportes = inject(ReporteService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private code: string | null = null;
  private request?: Subscription;
  private readonly submission = new IdempotentSubmission();
  private readonly scopeOptions = inject(ScopeOptionsService);
  private readonly branches = signal<readonly Sucursal[]>([]);
  private readonly warehouses = signal<BodegaResponse[]>([]);
  private readonly warehouseQuery = new Subject<number | null>();
  private readonly accounting = inject(ContabilidadService);
  readonly bookOptions = signal<{ id: number; label: string }[]>([]);
  readonly booksFailed = signal(false);
  readonly months = [...REPORTE_MESES];
  readonly branchesFailed = signal(false);
  readonly warehousesLoading = signal(false);
  readonly warehousesFailed = signal(false);
  readonly branchOptions = computed(() => this.branches().map(branch => ({ id: branch.id, label: branch.nombre })));
  readonly warehouseOptions = computed(() => warehouseOptions(this.warehouses()));

  readonly ui = REPORTES_UI.FORM;
  readonly common = REPORTES_UI.COMMON;

  readonly report = signal<ReporteDefinicion | null>(null);
  readonly fields = signal<Field[]>([]);
  readonly formatOptions = signal<{ value: ReporteFormato; label: string }[]>([]);
  readonly help = signal<string | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly rejected = new ServerFieldErrors();
  readonly periodMessage = signal<string | null>(null);
  readonly comparisonMessage = signal<string | null>(null);

  form: ParametrosForm = buildParameterForm([]);
  readonly format = new FormControl<ReporteFormato | null>(null);

  constructor() {
    this.warehouseQuery.pipe(
      tap(() => {
        this.warehousesLoading.set(true);
        this.warehousesFailed.set(false);
      }),
      switchMap(branchId => this.scopeOptions.warehouses(branchId).pipe(catchError(() => of(null)))),
      takeUntilDestroyed(),
    ).subscribe(list => {
      this.warehousesLoading.set(false);
      this.warehousesFailed.set(list === null);
      this.warehouses.set(list ?? []);
      // The chosen warehouse may not be of the chosen branch.
      const control = this.form.controls['bodegaId'];
      if (list && control && control.value !== null && !list.some(w => w.id === control.value)) control.setValue(null);
    });
    // The router reuses the component when only the report code changes.
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(params => {
      this.code = params.get('codigo');
      this.report.set(null);
      this.submitting.set(false);
      this.submitError.set(null);
      this.rejected.clear();
      this.periodMessage.set(null);
      this.comparisonMessage.set(null);
      this.load();
    });
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.request?.unsubscribe();
    this.request = this.reportes.catalogo().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: reports => {
        const report = reports.find(r => r.codigo === this.code) ?? null;
        if (report) this.prepare(report);
        this.report.set(report);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.loadError.set(loadErrorMessage(err, REPORTES_UI.CATALOG.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }

  submit(): void {
    const report = this.report();
    const format = this.format.value;
    if (!report?.permitido || !format || this.submitting()) return;
    this.submitError.set(null);
    this.rejected.clear();
    this.checkPeriod();
    if (this.form.invalid || this.periodMessage() || this.comparisonMessage()) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const request = { reporte: report.codigo, formato: format, parametros: toParameters(this.form.getRawValue()) };
    this.submitting.set(true);
    this.reportes.solicitar(request, this.submission.keyFor(request)).pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => void this.router.navigate(['/reportes/trabajos']),
        error: (err: UiError) => {
          this.submitting.set(false);
          if (this.rejected.show(err)) {
            const shown = ['formato', ...report.parametros.map(p => `parametros[${p.nombre}]`)];
            this.submitError.set(errorText(err, shown));
            focusFirstError(this.injector);
            return;
          }
          this.submitError.set(err.status === 403
            ? forbiddenText(err, this.common.MODULES_REQUIRED(report.modulos))
            : loadErrorMessage(err, this.ui.SUBMIT_ERROR));
        },
      });
  }

  private prepare(report: ReporteDefinicion): void {
    const fields = report.parametros.map(toField);
    this.fields.set(fields);
    this.form = buildParameterForm(report.parametros);
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.rejected.clear();
      this.checkPeriod();
    });
    this.formatOptions.set(report.formatos.map(value => ({ value, label: REPORTE_FORMATO_LABELS[value] })));
    this.format.setValue(report.formatos[0] ?? null);
    this.help.set(REPORTE_AYUDA_FISCAL[report.codigo] ?? null);
    this.branchesFailed.set(false);
    this.warehousesFailed.set(false);
    this.booksFailed.set(false);
    if (!report.permitido) return;
    if (fields.some(f => f.kind === 'book')) this.loadBooks();
    if (fields.some(f => f.kind === 'branch')) this.loadBranches();
    if (fields.some(f => f.kind === 'warehouse')) {
      this.form.controls['sucursalId']?.valueChanges.pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => this.loadWarehouses());
      this.loadWarehouses();
    }
  }

  // Without the permission to read books the report still runs on the main one.
  loadBooks(): void {
    this.booksFailed.set(false);
    this.accounting.libros().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: books => this.bookOptions.set(books.map(b => ({ id: b.id, label: `${b.codigo} · ${b.nombre}` }))),
      error: () => this.booksFailed.set(true),
    });
  }

  loadBranches(): void {
    this.branchesFailed.set(false);
    this.scopeOptions.branches().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: branches => this.branches.set(branches),
      error: () => this.branchesFailed.set(true),
    });
  }

  // Empty branch means every permitted one, not the active one.
  loadWarehouses(): void {
    const branch = this.form.controls['sucursalId']?.value;
    this.warehouseQuery.next(typeof branch === 'number' ? branch : null);
  }

  private checkPeriod(): void {
    const { desde, hasta, comparativoDesde, comparativoHasta } = this.form.getRawValue();
    this.periodMessage.set(periodError(desde, hasta));
    this.comparisonMessage.set(periodError(comparativoDesde, comparativoHasta));
  }
}
