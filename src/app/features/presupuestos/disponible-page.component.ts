import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Injector, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { COMPROMISO_ESTADO, CONTROL_LABELS, PRESUPUESTOS_UI } from '@core/constants/presupuestos.constants';
import { CompromisoPresupuesto, DisponiblePresupuesto } from '@core/models/presupuestos.model';
import { PresupuestoService } from '@core/services/presupuesto.service';
import { gestionError } from '@core/utils/gestion-error';
import { toPeriodo } from '@core/utils/periodo';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { ReferenciasStore } from '@shared/referencias/referencias.store';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { businessNow } from '@core/utils/business-date';

@Component({
  selector: 'app-disponible-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ReferenciasStore],
  imports: [CurrencyPipe, ReactiveFormsModule, ButtonModule, DatePickerModule, FechaInicialDirective, MessageModule, SelectModule, TableModule,
    TagModule, FormFieldComponent, LoadErrorComponent],
  template: `
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
    </div>
    @if (refs.failed().length) { <app-load-error [message]="refsError" severity="warn" (retry)="refs.retry()" /> }
    <form class="surface-panel form" [formGroup]="form" (ngSubmit)="query()">
      <div class="form-grid form-grid--3">
        <app-form-field [label]="labels.ACCOUNT" for="av-account" [control]="form.controls.cuenta">
          <p-select inputId="av-account" [ariaLabel]="labels.ACCOUNT" formControlName="cuenta" [options]="refs.cuentaOptions()" optionLabel="label"
            optionValue="value" [filter]="true" filterBy="label" appendTo="body" fluid />
        </app-form-field>
        <app-form-field [label]="ui.MONTH" for="av-month" [control]="form.controls.mes">
          <p-datepicker appFechaInicial inputId="av-month" formControlName="mes" view="month" dateFormat="mm/yy" appendTo="body" fluid />
        </app-form-field>
        <app-form-field [label]="labels.COST_CENTER" for="av-center">
          <p-select inputId="av-center" formControlName="centroCostoId" [options]="refs.centroOptions()" optionLabel="label"
            optionValue="value" [showClear]="true" [placeholder]="labels.ANY" appendTo="body" fluid />
        </app-form-field>
        <app-form-field [label]="labels.PROJECT" for="av-project">
          <p-select inputId="av-project" formControlName="proyectoId" [options]="refs.proyectoOptions()" optionLabel="label"
            optionValue="value" [showClear]="true" [placeholder]="labels.ANY" appendTo="body" fluid />
        </app-form-field>
        <app-form-field [label]="labels.BRANCH" for="av-branch">
          <p-select inputId="av-branch" formControlName="sucursalId" [options]="refs.sucursalOptions()" optionLabel="label"
            optionValue="value" [showClear]="true" [placeholder]="labels.ANY" appendTo="body" fluid />
        </app-form-field>
      </div>
      <p-button type="submit" [label]="ui.QUERY" icon="pi pi-search" [loading]="loading()" />
    </form>

    <section class="surface-panel" [attr.aria-label]="ui.AVAILABLE">
    @if (error()) { <app-load-error [message]="error()!" (retry)="query()" /> }
    @else if (result(); as r) {
      @if (!r.presupuestada) { <p-message severity="warn" [text]="ui.NOT_BUDGETED" /> }
      <p class="control">{{ control[r.control] }}</p>
      <dl class="figures" aria-live="polite">
        <div><dt>{{ ui.BUDGETED }}</dt><dd>{{ r.presupuestado | currency: 'USD' }}</dd></div>
        <div><dt>{{ ui.COMMITTED }}</dt><dd>{{ r.comprometido | currency: 'USD' }}</dd></div>
        <div><dt>{{ ui.CONSUMED }}</dt><dd>{{ r.consumido | currency: 'USD' }}</dd></div>
        <div><dt>{{ ui.OUTSIDE }}</dt><dd>{{ r.ejecutadoFuera | currency: 'USD' }}</dd></div>
        <div class="main"><dt>{{ ui.AVAILABLE }}</dt><dd [class.negative]="r.disponible < 0">{{ r.disponible | currency: 'USD' }}</dd></div>
      </dl>
    } @else { <p class="empty-msg">{{ ui.PENDING }}</p> }

    </section>

    <section class="surface-panel">
    <h2>{{ ui.COMMITMENTS }}</h2>
    @if (commitmentsError()) { <app-load-error [message]="commitmentsError()!" (retry)="loadCommitments()" /> }
    @else {
      <p-table [value]="commitments()" [loading]="loadingCommitments()" styleClass="p-datatable-sm" [scrollable]="true"
        [paginator]="commitments().length > 20" [rows]="20">
        <ng-template #header>
          <tr><th>{{ ui.DOCUMENT }}</th><th>{{ labels.ACCOUNT }}</th><th class="num">{{ ui.RESERVED }}</th>
            <th class="num">{{ ui.CONSUMED }}</th><th class="num">{{ ui.PENDING_AMOUNT }}</th><th>{{ labels.STATE }}</th>
            <th>{{ ui.WARNINGS }}</th></tr>
        </ng-template>
        <ng-template #body let-c>
          <tr>
            <td>{{ c.numero }}</td><td>{{ refs.cuentaLabel(c.cuenta) }}</td>
            <td class="num">{{ c.reservado | currency: 'USD' }}</td><td class="num">{{ c.consumido | currency: 'USD' }}</td>
            <td class="num">{{ c.pendiente | currency: 'USD' }}</td>
            <td><p-tag [value]="stateLabel(c.estado)" severity="info" /></td>
            <td>{{ warnings(c.advertencias) }}</td>
          </tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="7" class="empty-msg">{{ ui.NO_COMMITMENTS }}</td></tr></ng-template>
      </p-table>
    }
    </section>
  `,
  styles: `
    .figures { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: var(--space-sm); }
    .figures div { border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); padding: var(--space-sm); }
    .figures dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
    .figures dd { margin: 0; font-size: 1.25rem; font-weight: 600; }
    .figures .main { border-color: var(--p-primary-color); }
    .negative { color: var(--danger-text); }
    .num { text-align: right; white-space: nowrap; }
    .control { color: var(--p-text-muted-color); }
  `,
})
export class DisponiblePageComponent {
  private readonly api = inject(PresupuestoService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  readonly refs = inject(ReferenciasStore);

  readonly labels = PRESUPUESTOS_UI;
  readonly ui = PRESUPUESTOS_UI.AVAILABLE;
  readonly control = CONTROL_LABELS;
  readonly refsError = PRESUPUESTOS_UI.REFERENCES_ERROR;
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly result = signal<DisponiblePresupuesto | null>(null);
  readonly commitments = signal<CompromisoPresupuesto[]>([]);
  readonly loadingCommitments = signal(false);
  readonly commitmentsError = signal<string | null>(null);
  readonly form = new FormGroup({
    cuenta: new FormControl<string | null>(null, Validators.required),
    mes: new FormControl<Date | null>(businessNow(), Validators.required),
    centroCostoId: new FormControl<number | null>(null),
    proyectoId: new FormControl<number | null>(null),
    sucursalId: new FormControl<number | null>(null),
  });

  constructor() {
    this.refs.load('cuentas', 'centros', 'proyectos', 'sucursales');
    this.form.controls.mes.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.loadCommitments());
    this.loadCommitments();
  }

  stateLabel(state: unknown): string {
    return COMPROMISO_ESTADO[state as keyof typeof COMPROMISO_ESTADO] ?? String(state);
  }

  warnings(codes: string[]): string {
    return codes.map(c => this.ui.WARNING_LABELS[c] ?? c).join(', ');
  }

  query(): void {
    const { cuenta, mes, ...rest } = this.form.getRawValue();
    if (!cuenta || !mes) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.api.disponible({ cuenta, periodo: toPeriodo(mes), ...rest }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => { this.result.set(result); this.loading.set(false); },
      error: (e: unknown) => {
        this.result.set(null);
        this.error.set(gestionError(e, this.labels.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }

  loadCommitments(): void {
    const mes = this.form.controls.mes.value;
    if (!mes) return;
    this.loadingCommitments.set(true);
    this.commitmentsError.set(null);
    this.api.compromisos(toPeriodo(mes)).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => { this.commitments.set(list); this.loadingCommitments.set(false); },
      error: (e: unknown) => {
        this.commitmentsError.set(gestionError(e, this.labels.LOAD_ERROR));
        this.loadingCommitments.set(false);
      },
    });
  }
}
