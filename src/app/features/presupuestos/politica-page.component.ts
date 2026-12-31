import { ChangeDetectionStrategy, Component, DestroyRef, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { ToastModule } from 'primeng/toast';
import { CONTROL_LABELS, PRESUPUESTOS_UI } from '@core/constants/presupuestos.constants';
import { ControlPresupuestario, PoliticaPresupuestaria } from '@core/models/presupuestos.model';
import { PresupuestoService } from '@core/services/presupuesto.service';
import { SessionService } from '@core/services/session.service';
import { gestionError } from '@core/utils/gestion-error';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { ReferenciasStore } from '@shared/referencias/referencias.store';
import { command } from '@shared/utils/resource';
import { focusFirstError } from '@shared/forms/focus-first-error';

type ReglaForm = FormGroup<{ cuenta: FormControl<string | null>; control: FormControl<ControlPresupuestario> }>;

const reglaForm = (cuenta: string | null = null, control: ControlPresupuestario = 'HARD'): ReglaForm => new FormGroup({
  cuenta: new FormControl<string | null>(cuenta, Validators.required),
  control: new FormControl<ControlPresupuestario>(control, { nonNullable: true }),
});

@Component({
  selector: 'app-politica-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService, ReferenciasStore],
  imports: [ReactiveFormsModule, ButtonModule, MessageModule, ProgressSpinnerModule, SelectModule, ToastModule,
    FormFieldComponent, LoadErrorComponent, RequiereDeshabilitarDirective],
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
    </div>
    @if (loading()) {
      <div class="loading-center" role="status"><p-progressSpinner /></div>
    } @else if (error()) {
      <app-load-error [message]="error()!" (retry)="load()" />
    } @else {
      @if (refs.failed().length) { <app-load-error [message]="refsError" severity="warn" (retry)="refs.retry()" /> }
      <form class="surface-panel form" [formGroup]="form" (ngSubmit)="save()">
        <div class="form-grid">
          <app-form-field [label]="ui.DEFAULT" for="default-control" [error]="saving.of('controlDefecto')">
            <p-select inputId="default-control" formControlName="controlDefecto" [options]="controls" optionLabel="label"
              optionValue="value" appendTo="body" fluid />
          </app-form-field>
          <app-form-field [label]="ui.PURCHASES" for="purchases-account" [hint]="ui.PURCHASES_HINT" [error]="saving.of('cuentaCompras')">
            <p-select inputId="purchases-account" formControlName="cuentaCompras" [options]="refs.cuentaOptions()"
              optionLabel="label" optionValue="value" [filter]="true" filterBy="label" [showClear]="true" appendTo="body" fluid />
          </app-form-field>
        </div>
        <h2>{{ ui.EXCEPTIONS }}</h2>
        @if (!count()) { <p class="empty-msg">{{ ui.NONE }}</p> }
        <div formArrayName="cuentas">
          @for (row of form.controls.cuentas.controls; track row; let i = $index) {
            <div class="exception" [formGroupName]="i">
              <app-form-field [label]="labels.ACCOUNT" [for]="'exc-' + i" [control]="row.controls.cuenta"
                [error]="repeated() === i ? ui.REPEATED : saving.of('cuentas.' + i + '.cuenta')">
                <p-select [inputId]="'exc-' + i" formControlName="cuenta" [options]="refs.cuentaOptions()" optionLabel="label"
                  optionValue="value" [filter]="true" filterBy="label" appendTo="body" fluid />
              </app-form-field>
              <app-form-field [label]="ui.CONTROL" [for]="'ctl-' + i" [error]="saving.of('cuentas.' + i + '.control')">
                <p-select [inputId]="'ctl-' + i" formControlName="control" [options]="controls" optionLabel="label"
                  optionValue="value" appendTo="body" fluid />
              </app-form-field>
              @if (editable()) {
                <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true"
                  [ariaLabel]="ui.REMOVE(row.controls.cuenta.value ?? '')" (onClick)="remove(i)" />
              }
            </div>
          }
        </div>
        @if (saving.error()) { <p-message severity="error" role="alert" [text]="saving.error()!" /> }
        <div class="form-actions">
          @if (editable()) {
            <p-button type="button" [label]="ui.ADD" icon="pi pi-plus" severity="secondary" (onClick)="add()" />
          }
          <p-button type="button" [label]="labels.SAVE" icon="pi pi-save" [loading]="saving.busy()"
            appRequiereDeshabilitar="presupuestos.politica.gestionar" (onClick)="save()" />
        </div>
      </form>
    }
  `,
  styles: `.exception { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); align-items: end; gap: var(--space-sm); }`,
})
export class PoliticaPageComponent {
  private readonly api = inject(PresupuestoService);
  private readonly session = inject(SessionService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  readonly refs = inject(ReferenciasStore);

  readonly labels = PRESUPUESTOS_UI;
  readonly ui = PRESUPUESTOS_UI.POLICY;
  readonly refsError = PRESUPUESTOS_UI.REFERENCES_ERROR;
  readonly controls = (Object.keys(CONTROL_LABELS) as ControlPresupuestario[]).map(value => ({ value, label: CONTROL_LABELS[value] }));
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly count = signal(0);
  readonly repeated = signal(-1);
  readonly editable = signal(this.session.can('presupuestos.politica.gestionar'));
  readonly form = new FormGroup({
    controlDefecto: new FormControl<ControlPresupuestario>('SOFT', { nonNullable: true }),
    cuentaCompras: new FormControl<string | null>(null),
    cuentas: new FormArray<ReglaForm>([]),
  });
  readonly saving = command(['controlDefecto', 'cuentaCompras', 'cuentas.*.cuenta', 'cuentas.*.control'], this.form);

  constructor() {
    this.refs.load('cuentas');
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.politica().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: policy => { this.apply(policy); this.loading.set(false); },
      error: (e: unknown) => { this.error.set(gestionError(e, this.labels.LOAD_ERROR)); this.loading.set(false); },
    });
  }

  add(): void {
    this.form.controls.cuentas.push(reglaForm());
    this.count.set(this.form.controls.cuentas.length);
  }

  remove(index: number): void {
    this.form.controls.cuentas.removeAt(index);
    this.count.set(this.form.controls.cuentas.length);
  }

  save(): void {
    if (this.saving.busy() || !this.editable()) return;
    this.repeated.set(-1);
    const raw = this.form.getRawValue();
    const repeated = raw.cuentas.findIndex((r, i) => r.cuenta !== null && raw.cuentas.findIndex(o => o.cuenta === r.cuenta) !== i);
    if (this.form.invalid || repeated >= 0) {
      this.form.markAllAsTouched();
      this.repeated.set(repeated);
      focusFirstError(this.injector);
      return;
    }
    this.saving.run(this.api.guardarPolitica(raw as PoliticaPresupuestaria), policy => {
      this.apply(policy);
      this.toast.add({ severity: 'success', summary: this.ui.SAVED });
    });
  }

  private apply(policy: PoliticaPresupuestaria): void {
    const rows = this.form.controls.cuentas;
    rows.clear();
    policy.cuentas.forEach(r => rows.push(reglaForm(r.cuenta, r.control)));
    this.form.patchValue({ controlDefecto: policy.controlDefecto, cuentaCompras: policy.cuentaCompras });
    if (!this.editable()) this.form.disable({ emitEvent: false });
    this.count.set(rows.length);
  }
}
