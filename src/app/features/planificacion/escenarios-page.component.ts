import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ESCENARIO_ESTADO, ESCENARIO_SEVERITY, PLANIFICACION_UI, TIPO_ESCENARIO } from '@core/constants/planificacion.constants';
import { PRESUPUESTO_ESTADO } from '@core/constants/presupuestos.constants';
import { Escenario, TipoEscenario } from '@core/models/planificacion.model';
import { Presupuesto } from '@core/models/presupuestos.model';
import { PlanificacionService } from '@core/services/planificacion.service';
import { PresupuestoService } from '@core/services/presupuesto.service';
import { SessionService } from '@core/services/session.service';
import { gestionError } from '@core/utils/gestion-error';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { ReferenciasStore } from '@shared/referencias/referencias.store';
import { toIsoDate } from '../reportes/reportes-utils';
import { command } from '@shared/utils/resource';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { IsoDatePipe } from '../compras/ordenes/iso-date.pipe';
import { businessNow, dayEnd } from '@core/utils/business-date';

@Component({
  selector: 'app-escenarios-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ReferenciasStore],
  imports: [IsoDatePipe, ReactiveFormsModule, RouterLink, ButtonModule, DatePickerModule, FechaInicialDirective, DialogModule, InputTextModule, MessageModule,
    SelectModule, TableModule, TagModule, FormFieldComponent, LoadErrorComponent, RequiereDirective],
  template: `
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <div class="action-buttons">
        <p-button [label]="ui.RUBRICS" icon="pi pi-sliders-h" severity="secondary" [outlined]="true" routerLink="/planificacion/rubros" />
        <p-button *appRequiere="'planificacion.escenario.preparar'" [label]="ui.NEW" icon="pi pi-plus" (onClick)="open()" />
      </div>
    </div>
    @if (error()) {
      <app-load-error [message]="error()!" (retry)="load()" />
    } @else {
      <div class="surface-panel">
      <p-table [value]="rows()" [loading]="loading()" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header>
          <tr><th>{{ ui.CODE }}</th><th>{{ ui.NAME }}</th><th>{{ ui.TYPE }}</th><th>{{ ui.CUTOFF }}</th><th>{{ ui.STATE }}</th></tr>
        </ng-template>
        <ng-template #body let-row>
          <tr>
            <td><a [routerLink]="['/planificacion', row.id]">{{ row.codigo }}</a></td>
            <td>{{ row.nombre }}</td><td>{{ types[type(row.tipo)] }}</td><td>{{ row.corte | isoDate }}</td>
            <td>@if (row.versiones.at(-1); as v) { <p-tag [value]="states[state(v.estado)]" [severity]="severity[state(v.estado)]" /> }</td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="5" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
      </p-table>
      </div>
    }

    <p-dialog [header]="ui.NEW" [(visible)]="dialog" [modal]="true" styleClass="dialog-md">
      <form class="form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
        @if (refs.failed().length) { <app-load-error [message]="ui.BOOKS_ERROR" (retry)="refs.retry()" /> }
        @if (budgetsFailed()) { <p-message severity="warn" [text]="ui.BUDGET_ERROR" /> }
        @if (saving.error()) { <p-message severity="error" role="alert" [text]="saving.error()!" /> }
        <div class="form-grid">
          <app-form-field [label]="ui.CODE" for="sc-code" [control]="form.controls.codigo" [error]="saving.of('codigo')">
            <input pInputText id="sc-code" formControlName="codigo" maxlength="30" />
          </app-form-field>
          <app-form-field [label]="ui.NAME" for="sc-name" [control]="form.controls.nombre" [error]="saving.of('nombre')">
            <input pInputText id="sc-name" formControlName="nombre" maxlength="120" />
          </app-form-field>
          <app-form-field [label]="ui.TYPE" for="sc-type" [error]="saving.of('tipo')">
            <p-select inputId="sc-type" formControlName="tipo" [options]="typeOptions" optionLabel="label" optionValue="value" appendTo="body" fluid />
          </app-form-field>
          <app-form-field [label]="ui.BOOK" for="sc-book" [control]="form.controls.libroId" [error]="saving.of('libroId')">
            <p-select inputId="sc-book" formControlName="libroId" [options]="refs.libroOptions()" optionLabel="label" optionValue="value" appendTo="body" fluid />
          </app-form-field>
          <app-form-field [label]="ui.CUTOFF" for="sc-cutoff" [control]="form.controls.corte" [error]="saving.of('corte')">
            <p-datepicker appFechaInicial inputId="sc-cutoff" formControlName="corte" dateFormat="dd/mm/yy" [maxDate]="today" [showIcon]="true" appendTo="body" fluid />
          </app-form-field>
          <app-form-field [label]="ui.BASE_MONTHS" for="sc-base" [control]="form.controls.mesesBase" [hint]="ui.BASE_MONTHS_HINT" [error]="saving.of('mesesBase')">
            <input pInputText id="sc-base" type="number" min="1" max="12" formControlName="mesesBase" />
          </app-form-field>
          <app-form-field [label]="ui.HORIZON" for="sc-horizon" [control]="form.controls.horizonte" [error]="saving.of('horizonte')">
            <input pInputText id="sc-horizon" type="number" min="1" max="36" formControlName="horizonte" />
          </app-form-field>
          <app-form-field [label]="ui.BUDGET" for="sc-budget" [error]="saving.of('presupuestoVersionId')">
            <p-select inputId="sc-budget" formControlName="presupuestoVersionId" [options]="budgetOptions()" optionLabel="label"
              optionValue="value" [showClear]="true" [placeholder]="ui.NO_BUDGET" appendTo="body" fluid />
          </app-form-field>
        </div>
        <button type="submit" class="sr-only">{{ ui.SAVE }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="dialog.set(false)" />
        <p-button type="button" [label]="ui.SAVE" [loading]="saving.busy()" (onClick)="submit()" />
      </ng-template>
    </p-dialog>
  `,
})
export class EscenariosPageComponent {
  private readonly api = inject(PlanificacionService);
  private readonly budgets = inject(PresupuestoService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly submission = new IdempotentSubmission();
  readonly refs = inject(ReferenciasStore);

  readonly ui = PLANIFICACION_UI;
  readonly types = TIPO_ESCENARIO;
  readonly states = ESCENARIO_ESTADO;
  readonly severity = ESCENARIO_SEVERITY;
  readonly typeOptions = (Object.keys(TIPO_ESCENARIO) as TipoEscenario[]).map(value => ({ value, label: TIPO_ESCENARIO[value] }));
  readonly today = dayEnd(businessNow());
  readonly rows = signal<Escenario[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly dialog = signal(false);
  readonly budgetsFailed = signal(false);
  private readonly budgetList = signal<Presupuesto[]>([]);
  readonly budgetOptions = computed(() => this.budgetList().flatMap(b => b.versiones
    .filter(v => v.estado === 'APROBADO' || v.estado === 'VIGENTE')
    .map(v => ({ value: v.id, label: `${b.codigo} · ${b.nombre} ${b.ejercicio} · v${v.numero} ${PRESUPUESTO_ESTADO[v.estado]}` }))));
  readonly form = new FormGroup({
    codigo: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    nombre: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank] }),
    tipo: new FormControl<TipoEscenario>('BASE', { nonNullable: true }),
    libroId: new FormControl<number | null>(null, Validators.required),
    corte: new FormControl<Date | null>(businessNow(), Validators.required),
    mesesBase: new FormControl(3, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.max(12)] }),
    horizonte: new FormControl(12, { nonNullable: true, validators: [Validators.required, Validators.min(1), Validators.max(36)] }),
    presupuestoVersionId: new FormControl<number | null>(null),
  });
  readonly saving = command(['codigo', 'nombre', 'tipo', 'libroId', 'corte', 'mesesBase', 'horizonte', 'presupuestoVersionId'], this.form);

  constructor() {
    this.load();
  }

  type(value: unknown): TipoEscenario { return value as TipoEscenario; }

  state(value: unknown): keyof typeof ESCENARIO_ESTADO { return value as keyof typeof ESCENARIO_ESTADO; }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rows => { this.rows.set(rows); this.loading.set(false); },
      error: (e: unknown) => { this.error.set(gestionError(e, this.ui.LOAD_ERROR)); this.loading.set(false); },
    });
  }

  open(): void {
    this.form.reset();
    this.saving.reset();
    this.dialog.set(true);
    this.refs.load('libros');
    this.budgetsFailed.set(false);
    if (this.session.can('presupuestos.presupuesto.consultar')) {
      this.budgets.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: list => this.budgetList.set(list),
        error: () => this.budgetsFailed.set(true),
      });
    }
  }

  submit(): void {
    if (this.saving.busy()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const raw = this.form.getRawValue();
    const body = {
      codigo: raw.codigo.trim(), nombre: raw.nombre.trim(), tipo: raw.tipo, libroId: raw.libroId!,
      corte: toIsoDate(raw.corte!), mesesBase: Number(raw.mesesBase), horizonte: Number(raw.horizonte),
      presupuestoVersionId: raw.presupuestoVersionId,
    };
    this.saving.run(this.api.crear(body, this.submission.keyFor(body)),
      created => void this.router.navigate(['/planificacion', created.id]));
  }
}
