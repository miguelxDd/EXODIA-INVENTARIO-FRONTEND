import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { Subscription } from 'rxjs';
import {
  REPORTES_UI, REPORTE_AYUDA_FISCAL, REPORTE_FORMATO_LABELS, REPORTE_PARAMETRO_LABELS,
} from '@core/constants';
import { ReporteDefinicion, ReporteFormato, ReporteParametro } from '@core/models';
import { ReporteService, WarehouseCacheService } from '@core/services';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { ProductoPickerComponent } from '@shared/components/producto-picker/producto-picker.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import {
  ParametrosForm, UiError, buildParameterForm, loadErrorMessage, periodError, toParameters,
} from './reportes-utils';
import { forbiddenText } from '@core/utils/api-error';

type FieldKind = 'date' | 'product' | 'warehouse' | 'number';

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
      : nombre === 'bodegaId' ? 'warehouse' : 'number';
  return { name: nombre, kind, label, hint: descripcion && descripcion !== label ? descripcion : null };
}

@Component({
  selector: 'app-reporte-form-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule, RouterLink, ButtonModule, DatePickerModule, InputNumberModule, MessageModule,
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
                  [hint]="field.hint" [error]="field.name === 'hasta' ? periodMessage() : null">
                  @switch (field.kind) {
                    @case ('date') {
                      <p-datepicker [inputId]="'param-' + field.name" [formControlName]="field.name" dateFormat="dd/mm/yy"
                        [placeholder]="ui.DATE_PLACEHOLDER" [showIcon]="true" [showClear]="true" appendTo="body" fluid />
                    }
                    @case ('product') {
                      <app-producto-picker [inputId]="'param-' + field.name" [formControlName]="field.name"
                        [placeholder]="ui.SELECT_PRODUCT" />
                    }
                    @case ('warehouse') {
                      <p-select [inputId]="'param-' + field.name" [formControlName]="field.name"
                        [options]="warehouses.bodegaOptions()" optionLabel="label" optionValue="id" [filter]="true"
                        filterBy="label" [loading]="warehouses.bodegasLoading()" [showClear]="true"
                        [placeholder]="ui.SELECT_WAREHOUSE" appendTo="body" fluid />
                    }
                    @default {
                      <p-inputnumber [inputId]="'param-' + field.name" [formControlName]="field.name" [min]="1"
                        [useGrouping]="false" fluid />
                    }
                  }
                </app-form-field>
              }
              <app-form-field [label]="ui.FORMAT" for="report-format" [control]="format">
                <p-select inputId="report-format" [formControl]="format" [options]="formatOptions()" optionLabel="label"
                  optionValue="value" appendTo="body" fluid />
              </app-form-field>
            </div>
            @if (hasWarehouseField() && warehouses.bodegasFailed()) {
              <div class="note" role="alert">
                <p-message severity="warn" [text]="ui.WAREHOUSES_ERROR" />
                <p-button [label]="common.RETRY" severity="secondary" [text]="true" (onClick)="warehouses.loadBodegas(true)" />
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
  readonly warehouses = inject(WarehouseCacheService);

  readonly ui = REPORTES_UI.FORM;
  readonly common = REPORTES_UI.COMMON;

  readonly report = signal<ReporteDefinicion | null>(null);
  readonly fields = signal<Field[]>([]);
  readonly formatOptions = signal<{ value: ReporteFormato; label: string }[]>([]);
  readonly help = signal<string | null>(null);
  readonly hasWarehouseField = signal(false);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly submitting = signal(false);
  readonly submitError = signal<string | null>(null);
  readonly periodMessage = signal<string | null>(null);

  form: ParametrosForm = buildParameterForm([]);
  readonly format = new FormControl<ReporteFormato | null>(null);

  constructor() {
    // The router reuses the component when only the report code changes.
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe(params => {
      this.code = params.get('codigo');
      this.report.set(null);
      this.submitting.set(false);
      this.submitError.set(null);
      this.periodMessage.set(null);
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
    this.checkPeriod();
    if (this.form.invalid || this.periodMessage()) {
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
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.checkPeriod());
    this.formatOptions.set(report.formatos.map(value => ({ value, label: REPORTE_FORMATO_LABELS[value] })));
    this.format.setValue(report.formatos[0] ?? null);
    this.help.set(REPORTE_AYUDA_FISCAL[report.codigo] ?? null);
    const usesWarehouses = report.permitido && fields.some(f => f.kind === 'warehouse');
    this.hasWarehouseField.set(usesWarehouses);
    if (usesWarehouses) this.warehouses.loadBodegas();
  }

  private checkPeriod(): void {
    const { desde, hasta } = this.form.getRawValue();
    this.periodMessage.set(periodError(desde, hasta));
  }
}
