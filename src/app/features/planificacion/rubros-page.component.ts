import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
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
    ToastModule, LoadErrorComponent, RequiereDeshabilitarDirective],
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
      @if (!count()) { <p class="empty-msg">{{ ui.EMPTY }}</p> }
      @for (row of rows.controls; track row; let i = $index) {
        <form class="rule" [formGroup]="row" (ngSubmit)="save()">
          <label>{{ ui.PREFIX }} <input pInputText formControlName="prefijo" maxlength="20" /></label>
          <label>{{ ui.RUBRIC }}
            <p-select formControlName="rubro" [options]="rubrics" optionLabel="label" optionValue="value" appendTo="body"
              [ariaLabel]="ui.RUBRIC" />
          </label>
          @if (editable) {
            <p-button type="button" icon="pi pi-trash" severity="danger" [text]="true"
              [ariaLabel]="ui.REMOVE(row.controls.prefijo.value)" (onClick)="remove(i)" />
          }
        </form>
      }
      @if (saveError()) { <p-message severity="error" role="alert" [text]="saveError()!" /> }
      <div class="action-buttons">
        @if (editable) { <p-button [label]="ui.ADD" icon="pi pi-plus" severity="secondary" (onClick)="add()" /> }
        <p-button [label]="labels.SAVE" icon="pi pi-save" [loading]="saving()"
          appRequiereDeshabilitar="planificacion.escenario.preparar" (onClick)="save()" />
      </div>
    }
  `,
  styles: `
    .rule { display: flex; flex-wrap: wrap; gap: var(--space-sm); align-items: end; margin-bottom: var(--space-sm); }
    .rule label { display: flex; flex-direction: column; gap: 0.25rem; }
  `,
})
export class RubrosPageComponent {
  private readonly api = inject(PlanificacionService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly labels = PLANIFICACION_UI;
  readonly ui = PLANIFICACION_UI.RUBRICS_UI;
  readonly editable = inject(SessionService).can('planificacion.escenario.preparar');
  readonly rubrics = (Object.keys(RUBROS) as Rubro[]).map(value => ({ value, label: RUBROS[value] }));
  readonly rows = new FormArray<Regla>([]);
  readonly count = signal(0);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);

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
    if (this.saving() || !this.editable) return;
    if (this.rows.invalid) {
      this.rows.markAllAsTouched();
      return;
    }
    const rules = this.rows.getRawValue().map(r => ({ prefijo: r.prefijo.trim(), rubro: r.rubro }));
    if (new Set(rules.map(r => r.prefijo)).size !== rules.length) {
      this.saveError.set(this.ui.REPEATED);
      return;
    }
    this.saving.set(true);
    this.saveError.set(null);
    this.api.guardarRubros(rules).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => { this.apply(saved); this.saving.set(false); this.toast.add({ severity: 'success', summary: this.ui.SAVED }); },
      error: (e: unknown) => { this.saving.set(false); this.saveError.set(gestionError(e, this.labels.ACTION_ERROR)); },
    });
  }

  private apply(rules: Record<string, Rubro>): void {
    this.rows.clear();
    Object.entries(rules).forEach(([prefix, rubric]) => this.rows.push(regla(prefix, rubric)));
    if (!this.editable) this.rows.disable();
    this.count.set(this.rows.length);
  }
}
