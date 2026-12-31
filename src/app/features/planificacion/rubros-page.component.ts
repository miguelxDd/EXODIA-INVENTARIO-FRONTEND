import { ChangeDetectionStrategy, Injector, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { ToastModule } from 'primeng/toast';
import { PLANIFICACION_UI, RUBROS } from '@core/constants/planificacion.constants';
import { Rubro } from '@core/models/planificacion.model';
import { PlanificacionService } from '@core/services/planificacion.service';
import { SessionService } from '@core/services/session.service';
import { gestionError } from '@core/utils/gestion-error';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { command } from '@shared/utils/resource';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';

type Regla = FormGroup<{ prefijo: FormControl<string>; rubro: FormControl<Rubro> }>;

const regla = (prefijo = '', rubro: Rubro = 'GASTO'): Regla => new FormGroup({
  prefijo: new FormControl(prefijo, { nonNullable: true, validators: [Validators.required, Validators.pattern(/^\s*[\w.-]+\s*$/)] }),
  rubro: new FormControl<Rubro>(rubro, { nonNullable: true }),
});

@Component({
  selector: 'app-rubros-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, MessageModule, ProgressSpinnerModule, SelectModule,
    ToastModule, LoadErrorComponent, RequiereDeshabilitarDirective, FormFieldComponent],
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <p-button [label]="labels.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/planificacion" />
    </div>
    @if (loading()) {
      <div class="loading-center" role="status"><p-progressSpinner /></div>
    } @else if (error()) {
      <app-load-error [message]="error()!" (retry)="load()" />
    } @else {
      <div class="surface-panel">
      @if (!count()) { <p class="empty-msg">{{ ui.EMPTY }}</p> }
      @for (row of rows.controls; track row; let i = $index) {
        <form class="rule" [formGroup]="row" (ngSubmit)="save()">
          <app-form-field [label]="ui.PREFIX" [for]="'prefix-' + i" [control]="row.controls.prefijo"
            [error]="repeated() === i ? ui.REPEATED : saving.of('rubros.' + i + '.prefijo')">
            <input pInputText [id]="'prefix-' + i" formControlName="prefijo" maxlength="20" />
          </app-form-field>
          <app-form-field [label]="ui.RUBRIC" [for]="'rubric-' + i" [error]="saving.of('rubros.' + i + '.rubro')">
            <p-select [inputId]="'rubric-' + i" formControlName="rubro" [options]="rubrics" optionLabel="label" optionValue="value"
              appendTo="body" />
          </app-form-field>
          @if (editable) {
            <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true"
              [ariaLabel]="ui.REMOVE(row.controls.prefijo.value)" (onClick)="remove(i)" />
          }
        </form>
      }
      @if (saving.error()) { <p-message severity="error" role="alert" [text]="saving.error()!" /> }
      <div class="action-buttons">
        @if (editable) { <p-button [label]="ui.ADD" icon="pi pi-plus" severity="secondary" (onClick)="add()" /> }
        <p-button [label]="labels.SAVE" icon="pi pi-save" [loading]="saving.busy()"
          appRequiereDeshabilitar="planificacion.escenario.preparar" (onClick)="save()" />
      </div>
      </div>
    }
  `,
  styles: `
    .rule { display: flex; flex-wrap: wrap; gap: var(--space-sm); align-items: start; margin-bottom: var(--space-sm); }
    .rule > p-button { margin-top: 1.4rem; }
  `,
})
export class RubrosPageComponent {
  private readonly api = inject(PlanificacionService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly labels = PLANIFICACION_UI;
  readonly ui = PLANIFICACION_UI.RUBRICS_UI;
  readonly editable = inject(SessionService).can('planificacion.escenario.preparar');
  readonly rubrics = (Object.keys(RUBROS) as Rubro[]).map(value => ({ value, label: RUBROS[value] }));
  readonly rows = new FormArray<Regla>([]);
  readonly count = signal(0);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly saving = command(['rubros.*.prefijo', 'rubros.*.rubro']);
  readonly repeated = signal(-1);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.rubros().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rules => { this.apply(rules); this.loading.set(false); },
      error: (e: unknown) => { this.error.set(gestionError(e, this.labels.LOAD_ERROR)); this.loading.set(false); },
    });
  }

  add(): void {
    this.rows.push(regla());
    this.count.set(this.rows.length);
  }

  remove(index: number): void {
    this.rows.removeAt(index);
    this.count.set(this.rows.length);
  }

  save(): void {
    if (this.saving.busy() || !this.editable) return;
    const rules = this.rows.getRawValue().map(r => ({ prefijo: r.prefijo.trim(), rubro: r.rubro }));
    this.repeated.set(rules.findIndex((r, i) => rules.findIndex(o => o.prefijo === r.prefijo) !== i));
    if (this.rows.invalid || this.repeated() >= 0) {
      this.rows.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    this.saving.run(this.api.guardarRubros(rules), saved => {
      this.apply(saved);
      this.toast.add({ severity: 'success', summary: this.ui.SAVED });
    });
  }

  private apply(rules: Record<string, Rubro>): void {
    this.rows.clear();
    Object.entries(rules).forEach(([prefix, rubric]) => this.rows.push(regla(prefix, rubric)));
    if (!this.editable) this.rows.disable();
    this.count.set(this.rows.length);
  }
}
